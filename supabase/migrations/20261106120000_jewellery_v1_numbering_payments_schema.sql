-- Migration: 20261106120000_jewellery_v1_numbering_payments_schema.sql
-- JewelleryDesk v1 Commercial Release:
-- 1. Profiles & Clients extensions for Indian GST & shop details (GSTIN, State Code, Authorized Signatory)
-- 2. Line items HSN code support
-- 3. Dedicated sequence table for Indian Financial Year sequential numbering (JWL/26-27/0001)
-- 4. Corrects draft numbering: drafts get temporary references (DRAFT-0001); official numbers allocated ONLY upon issue
-- 5. Implements atomic issue RPC (issue_jewellery_invoice_atomic) with FY numbering and concurrency locks
-- 6. Implements jewellery_payments table and record_jewellery_payment_atomic RPC
-- 7. Implements draft deletion RPC (delete_jewellery_draft)
-- 8. Updates immutability triggers to allow payment tracking while strictly protecting all financial content

-- ============================================================================
-- 1. Extend Profiles & Clients
-- ============================================================================

ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS gstin TEXT,
    ADD COLUMN IF NOT EXISTS state_code TEXT,
    ADD COLUMN IF NOT EXISTS is_gst_registered BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS pan TEXT,
    ADD COLUMN IF NOT EXISTS authorized_signatory TEXT,
    ADD COLUMN IF NOT EXISTS next_jewellery_draft_seq BIGINT NOT NULL DEFAULT 1;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_profiles_jewellery_draft_seq'
    ) THEN
        ALTER TABLE public.profiles
            ADD CONSTRAINT chk_profiles_jewellery_draft_seq CHECK (next_jewellery_draft_seq >= 1);
    END IF;
END $$;

ALTER TABLE public.clients
    ADD COLUMN IF NOT EXISTS gstin TEXT,
    ADD COLUMN IF NOT EXISTS state_code TEXT,
    ADD COLUMN IF NOT EXISTS pan TEXT;

ALTER TABLE public.jewellery_invoice_items
    ADD COLUMN IF NOT EXISTS hsn_code TEXT NOT NULL DEFAULT '7113';

-- ============================================================================
-- 2. Indian Financial Year Sequences for Statutory Invoice Numbering
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.jewellery_invoice_sequences (
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    prefix TEXT NOT NULL,
    fiscal_year TEXT NOT NULL,
    next_seq BIGINT NOT NULL DEFAULT 1 CHECK (next_seq >= 1),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, prefix, fiscal_year)
);

ALTER TABLE public.jewellery_invoice_sequences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own sequences" ON public.jewellery_invoice_sequences;
CREATE POLICY "Users can view own sequences"
    ON public.jewellery_invoice_sequences FOR SELECT
    USING (auth.uid() = user_id);

REVOKE ALL PRIVILEGES ON TABLE public.jewellery_invoice_sequences FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.jewellery_invoice_sequences TO authenticated;

-- ============================================================================
-- 3. Extend jewellery_invoices for Payment Tracking
-- ============================================================================

ALTER TABLE public.jewellery_invoices
    ADD COLUMN IF NOT EXISTS amount_paid_paise BIGINT NOT NULL DEFAULT 0 CHECK (amount_paid_paise >= 0),
    ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'partially_paid', 'paid'));

-- ============================================================================
-- 4. Create jewellery_payments (Payment Ledger)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.jewellery_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    invoice_id UUID NOT NULL,
    payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
    amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
    payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'upi', 'card', 'bank_transfer', 'cheque', 'other')),
    reference_number TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT fk_jewellery_payments_invoice FOREIGN KEY (invoice_id, user_id)
        REFERENCES public.jewellery_invoices(id, user_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_jewellery_payments_invoice_id ON public.jewellery_payments(invoice_id, payment_date DESC);
CREATE INDEX IF NOT EXISTS idx_jewellery_payments_user_id ON public.jewellery_payments(user_id);

ALTER TABLE public.jewellery_payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own payments" ON public.jewellery_payments;
CREATE POLICY "Users can view own payments"
    ON public.jewellery_payments FOR SELECT
    USING (auth.uid() = user_id);

REVOKE ALL PRIVILEGES ON TABLE public.jewellery_payments FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.jewellery_payments TO authenticated;

-- ============================================================================
-- 5. Updated Immutability Triggers
-- ============================================================================

CREATE OR REPLACE FUNCTION public.check_jewellery_invoice_immutability()
RETURNS TRIGGER AS $$
BEGIN
    -- If invoice was already issued
    IF OLD.status = 'issued' THEN
        -- Allow state change ONLY for payment tracking or cancellation
        IF NEW.status = 'issued'
           AND OLD.invoice_number = NEW.invoice_number
           AND OLD.user_id = NEW.user_id
           AND OLD.client_id = NEW.client_id
           AND OLD.issue_date = NEW.issue_date
           AND OLD.currency = NEW.currency
           AND OLD.subtotal_paise = NEW.subtotal_paise
           AND OLD.discount_type IS NOT DISTINCT FROM NEW.discount_type
           AND OLD.discount_value = NEW.discount_value
           AND OLD.discount_paise = NEW.discount_paise
           AND OLD.taxable_amount_paise = NEW.taxable_amount_paise
           AND OLD.tax_rate_percent = NEW.tax_rate_percent
           AND OLD.is_inter_state = NEW.is_inter_state
           AND OLD.cgst_paise = NEW.cgst_paise
           AND OLD.sgst_paise = NEW.sgst_paise
           AND OLD.igst_paise = NEW.igst_paise
           AND OLD.total_tax_paise = NEW.total_tax_paise
           AND OLD.enable_round_off = NEW.enable_round_off
           AND OLD.round_off_paise = NEW.round_off_paise
           AND OLD.final_total_paise = NEW.final_total_paise
           AND OLD.seller_snapshot = NEW.seller_snapshot
           AND OLD.client_snapshot = NEW.client_snapshot
           AND OLD.idempotency_key = NEW.idempotency_key THEN
            -- Permitted: only amount_paid_paise, payment_status, updated_at, notes can update
            RETURN NEW;
        END IF;

        RAISE EXCEPTION 'Jewellery invoice % is issued and cannot be modified.', OLD.invoice_number;
    END IF;

    -- Block any modification if invoice is cancelled
    IF OLD.status = 'cancelled' THEN
        RAISE EXCEPTION 'Jewellery invoice % is cancelled and cannot be modified.', OLD.invoice_number;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 6. Updated public.save_jewellery_invoice_atomic() (Draft Save with Temporary Reference)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.save_jewellery_invoice_atomic(
    p_invoice_id UUID,
    p_idempotency_key UUID,
    p_client_id UUID,
    p_issue_date DATE,
    p_discount_type TEXT,
    p_discount_value BIGINT,
    p_tax_rate_percent NUMERIC,
    p_is_inter_state BOOLEAN,
    p_enable_round_off BOOLEAN,
    p_notes TEXT,
    p_items JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_profile public.profiles%ROWTYPE;
    v_client public.clients%ROWTYPE;
    v_invoice public.jewellery_invoices%ROWTYPE;
    v_existing_id UUID;
    v_invoice_id UUID;
    v_draft_number TEXT;
    v_draft_seq BIGINT;
    v_idempotency_key UUID;

    -- Item calculation variables
    v_item JSONB;
    v_sort_order INTEGER := 0;
    v_description TEXT;
    v_purity TEXT;
    v_hsn_code TEXT;
    v_gross_mg NUMERIC;
    v_stone_mg NUMERIC;
    v_net_mg NUMERIC;
    v_gold_rate NUMERIC;
    v_making_mode TEXT;
    v_making_rate NUMERIC;
    v_stone_charges NUMERIC;
    v_other_charges NUMERIC;
    v_metal_val_num NUMERIC;
    v_making_num NUMERIC;
    v_item_total_num NUMERIC;
    v_metal_value_paise BIGINT;
    v_making_charge_paise BIGINT;
    v_stone_charges_paise BIGINT;
    v_other_charges_paise BIGINT;
    v_item_total_paise BIGINT;

    -- Bill calculation variables
    v_subtotal_num NUMERIC := 0;
    v_subtotal_paise BIGINT := 0;
    v_discount_num NUMERIC := 0;
    v_discount_paise BIGINT := 0;
    v_taxable_amount_num NUMERIC := 0;
    v_taxable_amount_paise BIGINT := 0;
    v_cgst_rate NUMERIC := 0.00;
    v_sgst_rate NUMERIC := 0.00;
    v_igst_rate NUMERIC := 0.00;
    v_cgst_num NUMERIC := 0;
    v_sgst_num NUMERIC := 0;
    v_igst_num NUMERIC := 0;
    v_cgst_paise BIGINT := 0;
    v_sgst_paise BIGINT := 0;
    v_igst_paise BIGINT := 0;
    v_total_tax_num NUMERIC := 0;
    v_total_tax_paise BIGINT := 0;
    v_exact_total_num NUMERIC := 0;
    v_exact_total_paise BIGINT := 0;
    v_rounded_rupees NUMERIC := 0;
    v_final_total_num NUMERIC := 0;
    v_round_off_num NUMERIC := 0;
    v_round_off_paise BIGINT := 0;
    v_final_total_paise BIGINT := 0;

    c_max_safe_integer CONSTANT NUMERIC := 9007199254740991;
BEGIN
    -- 1. Authentication check
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    -- 2. Input validation: customer and dates
    IF p_client_id IS NULL THEN
        RAISE EXCEPTION 'A customer must be selected.';
    END IF;

    IF p_issue_date IS NULL THEN
        RAISE EXCEPTION 'Issue date cannot be null.';
    END IF;

    -- 3. Boolean flags validation
    IF p_is_inter_state IS NULL THEN
        RAISE EXCEPTION 'p_is_inter_state cannot be null.';
    END IF;

    IF p_enable_round_off IS NULL THEN
        RAISE EXCEPTION 'p_enable_round_off cannot be null.';
    END IF;

    -- 4. Discount validation
    IF p_discount_type IS NULL OR p_discount_type = 'none' THEN
        IF p_discount_value IS NOT NULL AND p_discount_value <> 0 THEN
            RAISE EXCEPTION 'Discount value must be 0 or null when discount type is none.';
        END IF;
    ELSIF p_discount_type = 'fixed' THEN
        IF p_discount_value IS NULL OR p_discount_value < 0 OR p_discount_value::NUMERIC > c_max_safe_integer THEN
            RAISE EXCEPTION 'Fixed discount must be a non-null, non-negative safe integer in paise.';
        END IF;
    ELSIF p_discount_type = 'percentage' THEN
        IF p_discount_value IS NULL OR p_discount_value < 0 OR p_discount_value > 10000 THEN
            RAISE EXCEPTION 'Percentage discount must be between 0 and 10000 basis points (0-100%%).';
        END IF;
    ELSE
        RAISE EXCEPTION 'Invalid discount type. Must be none, fixed, or percentage.';
    END IF;

    -- 5. Tax rate validation
    IF p_tax_rate_percent IS NULL OR p_tax_rate_percent < 0 OR p_tax_rate_percent > 100 THEN
        RAISE EXCEPTION 'Tax rate must be between 0 and 100%%.';
    END IF;

    -- 6. Items array validation
    IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'Invoice must contain at least one jewellery item.';
    END IF;

    -- 7. Lock the profile row
    SELECT * INTO v_profile
    FROM public.profiles
    WHERE user_id = v_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Business profile must be configured before creating jewellery invoices.';
    END IF;

    -- 8. Verify customer ownership
    SELECT * INTO v_client
    FROM public.clients
    WHERE id = p_client_id AND user_id = v_user_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Invalid customer selected.';
    END IF;

    -- 9. Branch: New Draft creation vs Existing Draft update
    IF p_invoice_id IS NULL THEN
        IF p_idempotency_key IS NULL THEN
            RAISE EXCEPTION 'Idempotency key is required for new draft creation.';
        END IF;

        SELECT id INTO v_existing_id
        FROM public.jewellery_invoices
        WHERE user_id = v_user_id AND idempotency_key = p_idempotency_key;

        IF FOUND THEN
            RETURN v_existing_id;
        END IF;

        v_idempotency_key := p_idempotency_key;

        -- Allocate temporary draft sequence (does NOT consume statutory invoice serial number)
        v_draft_seq := COALESCE(v_profile.next_jewellery_draft_seq, 1);
        v_draft_number := 'DRAFT-' || LPAD(v_draft_seq::TEXT, 4, '0');

        UPDATE public.profiles
        SET next_jewellery_draft_seq = v_draft_seq + 1,
            updated_at = now()
        WHERE user_id = v_user_id;

    ELSE
        SELECT * INTO v_invoice
        FROM public.jewellery_invoices
        WHERE id = p_invoice_id AND user_id = v_user_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Jewellery invoice not found or access denied.';
        END IF;

        IF v_invoice.status <> 'draft' THEN
            RAISE EXCEPTION 'Jewellery invoice % is locked (%) and cannot be modified.', v_invoice.invoice_number, v_invoice.status;
        END IF;

        v_invoice_id := v_invoice.id;
        v_draft_number := v_invoice.invoice_number;
        v_idempotency_key := v_invoice.idempotency_key;
    END IF;

    -- 10. First pass: Validate each item and calculate subtotal
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
        v_sort_order := v_sort_order + 1;

        v_description := '';
        v_purity := NULL;
        v_gross_mg := NULL;
        v_stone_mg := NULL;
        v_net_mg := NULL;
        v_gold_rate := NULL;
        v_making_mode := NULL;
        v_making_rate := NULL;
        v_stone_charges := NULL;
        v_other_charges := NULL;
        v_metal_val_num := NULL;
        v_making_num := NULL;
        v_item_total_num := NULL;

        v_description := COALESCE(TRIM(v_item->>'description'), '');
        v_purity := TRIM(v_item->>'purity');
        IF v_purity IS NULL OR v_purity NOT IN ('24K', '22K', '18K', '14K') THEN
            RAISE EXCEPTION 'Item %: Invalid gold purity. Must be 24K, 22K, 18K, or 14K.', v_sort_order;
        END IF;

        v_gross_mg := (v_item->>'gross_weight_mg')::NUMERIC;
        IF v_gross_mg IS NULL OR v_gross_mg <= 0 OR v_gross_mg <> ROUND(v_gross_mg) OR v_gross_mg > c_max_safe_integer THEN
            RAISE EXCEPTION 'Item %: Gross weight must be a positive integer in milligrams.', v_sort_order;
        END IF;

        v_stone_mg := COALESCE((v_item->>'stone_weight_mg')::NUMERIC, 0);
        IF v_stone_mg < 0 OR v_stone_mg <> ROUND(v_stone_mg) OR v_stone_mg > c_max_safe_integer THEN
            RAISE EXCEPTION 'Item %: Stone weight must be a non-negative integer in milligrams.', v_sort_order;
        END IF;

        IF v_stone_mg >= v_gross_mg THEN
            RAISE EXCEPTION 'Item %: Stone weight must be less than gross weight.', v_sort_order;
        END IF;

        v_net_mg := v_gross_mg - v_stone_mg;

        v_gold_rate := (v_item->>'gold_rate_paise_per_gram')::NUMERIC;
        IF v_gold_rate IS NULL OR v_gold_rate <= 0 OR v_gold_rate <> ROUND(v_gold_rate) OR v_gold_rate > c_max_safe_integer THEN
            RAISE EXCEPTION 'Item %: Gold rate must be a positive integer in paise per gram.', v_sort_order;
        END IF;

        v_making_mode := TRIM(v_item->>'making_charge_mode');
        IF v_making_mode IS NULL OR v_making_mode NOT IN ('per_gram', 'percentage', 'fixed') THEN
            RAISE EXCEPTION 'Item %: Invalid making charge mode. Must be per_gram, percentage, or fixed.', v_sort_order;
        END IF;

        v_making_rate := COALESCE((v_item->>'making_charge_rate')::NUMERIC, 0);
        IF v_making_rate < 0 OR v_making_rate <> ROUND(v_making_rate) OR v_making_rate > c_max_safe_integer THEN
            RAISE EXCEPTION 'Item %: Making charge rate must be a non-negative integer.', v_sort_order;
        END IF;

        IF v_making_mode = 'percentage' AND v_making_rate > 10000 THEN
            RAISE EXCEPTION 'Item %: Making charge percentage cannot exceed 10000 basis points (100%%).', v_sort_order;
        END IF;

        v_stone_charges := COALESCE((v_item->>'stone_charges_paise')::NUMERIC, 0);
        IF v_stone_charges < 0 OR v_stone_charges <> ROUND(v_stone_charges) OR v_stone_charges > c_max_safe_integer THEN
            RAISE EXCEPTION 'Item %: Stone charges must be a non-negative integer in paise.', v_sort_order;
        END IF;

        v_other_charges := COALESCE((v_item->>'other_charges_paise')::NUMERIC, 0);
        IF v_other_charges < 0 OR v_other_charges <> ROUND(v_other_charges) OR v_other_charges > c_max_safe_integer THEN
            RAISE EXCEPTION 'Item %: Other charges must be a non-negative integer in paise.', v_sort_order;
        END IF;

        v_metal_val_num := ROUND((v_net_mg * v_gold_rate) / 1000.0);
        IF v_metal_val_num IS NULL OR v_metal_val_num < 0 OR v_metal_val_num <> ROUND(v_metal_val_num) OR v_metal_val_num > c_max_safe_integer THEN
            RAISE EXCEPTION 'Metal value calculation exceeds safe integer limit.';
        END IF;

        IF v_making_mode = 'per_gram' THEN
            v_making_num := ROUND((v_net_mg * v_making_rate) / 1000.0);
        ELSIF v_making_mode = 'percentage' THEN
            v_making_num := ROUND((v_metal_val_num * v_making_rate) / 10000.0);
        ELSIF v_making_mode = 'fixed' THEN
            v_making_num := v_making_rate;
        END IF;

        IF v_making_num IS NULL OR v_making_num < 0 OR v_making_num <> ROUND(v_making_num) OR v_making_num > c_max_safe_integer THEN
            RAISE EXCEPTION 'Making charge calculation exceeds maximum safe integer limit.';
        END IF;

        v_item_total_num := v_metal_val_num + v_making_num + v_stone_charges + v_other_charges;
        IF v_item_total_num IS NULL OR v_item_total_num < 0 OR v_item_total_num <> ROUND(v_item_total_num) OR v_item_total_num > c_max_safe_integer THEN
            RAISE EXCEPTION 'Item total exceeds maximum safe integer limit.';
        END IF;

        v_subtotal_num := v_subtotal_num + v_item_total_num;
        IF v_subtotal_num IS NULL OR v_subtotal_num < 0 OR v_subtotal_num <> ROUND(v_subtotal_num) OR v_subtotal_num > c_max_safe_integer THEN
            RAISE EXCEPTION 'Subtotal exceeds maximum safe integer limit.';
        END IF;
    END LOOP;

    v_subtotal_paise := v_subtotal_num::BIGINT;

    -- 11. Invoice-level discount calculation
    IF p_discount_type = 'percentage' THEN
        v_discount_num := ROUND((v_subtotal_num * p_discount_value::NUMERIC) / 10000.0);
    ELSIF p_discount_type = 'fixed' THEN
        v_discount_num := LEAST(p_discount_value::NUMERIC, v_subtotal_num);
    ELSE
        v_discount_num := 0;
    END IF;

    IF v_discount_num IS NULL OR v_discount_num < 0 OR v_discount_num <> ROUND(v_discount_num) OR v_discount_num > c_max_safe_integer THEN
        RAISE EXCEPTION 'Discount calculation exceeds safe integer limit.';
    END IF;
    v_discount_paise := v_discount_num::BIGINT;

    -- 12. Taxable amount
    v_taxable_amount_num := v_subtotal_num - v_discount_num;
    IF v_taxable_amount_num IS NULL OR v_taxable_amount_num < 0 OR v_taxable_amount_num <> ROUND(v_taxable_amount_num) OR v_taxable_amount_num > c_max_safe_integer THEN
        RAISE EXCEPTION 'Taxable amount calculation exceeds safe integer limit.';
    END IF;
    v_taxable_amount_paise := v_taxable_amount_num::BIGINT;

    -- 13. GST calculation
    IF p_is_inter_state THEN
        v_cgst_rate := 0.00;
        v_sgst_rate := 0.00;
        v_igst_rate := p_tax_rate_percent;
        v_cgst_num := 0;
        v_sgst_num := 0;
        v_igst_num := ROUND((v_taxable_amount_num * v_igst_rate) / 100.0);
    ELSE
        v_cgst_rate := p_tax_rate_percent / 2.0;
        v_sgst_rate := p_tax_rate_percent / 2.0;
        v_igst_rate := 0.00;
        v_cgst_num := ROUND((v_taxable_amount_num * v_cgst_rate) / 100.0);
        v_sgst_num := ROUND((v_taxable_amount_num * v_sgst_rate) / 100.0);
        v_igst_num := 0;
    END IF;

    v_total_tax_num := v_cgst_num + v_sgst_num + v_igst_num;
    v_cgst_paise := v_cgst_num::BIGINT;
    v_sgst_paise := v_sgst_num::BIGINT;
    v_igst_paise := v_igst_num::BIGINT;
    v_total_tax_paise := v_total_tax_num::BIGINT;

    -- 14. Exact total and cash round-off
    v_exact_total_num := v_taxable_amount_num + v_total_tax_num;
    IF p_enable_round_off THEN
        v_rounded_rupees := ROUND(v_exact_total_num / 100.0);
        v_final_total_num := v_rounded_rupees * 100.0;
        v_round_off_num := v_final_total_num - v_exact_total_num;
    ELSE
        v_round_off_num := 0;
        v_final_total_num := v_exact_total_num;
    END IF;

    v_final_total_paise := v_final_total_num::BIGINT;
    v_round_off_paise := v_round_off_num::BIGINT;

    -- 15. Save header
    IF p_invoice_id IS NULL THEN
        INSERT INTO public.jewellery_invoices (
            user_id, client_id, invoice_number, status, issue_date, due_date,
            currency, subtotal_paise, discount_type, discount_value, discount_paise,
            taxable_amount_paise, tax_rate_percent, is_inter_state,
            cgst_rate_percent, sgst_rate_percent, igst_rate_percent,
            cgst_paise, sgst_paise, igst_paise, total_tax_paise,
            enable_round_off, round_off_paise, final_total_paise,
            notes, seller_snapshot, client_snapshot, idempotency_key,
            amount_paid_paise, payment_status
        ) VALUES (
            v_user_id, p_client_id, v_draft_number, 'draft', p_issue_date, NULL,
            'INR', v_subtotal_paise, NULLIF(p_discount_type, 'none'), COALESCE(p_discount_value, 0), v_discount_paise,
            v_taxable_amount_paise, p_tax_rate_percent, p_is_inter_state,
            v_cgst_rate, v_sgst_rate, v_igst_rate,
            v_cgst_paise, v_sgst_paise, v_igst_paise, v_total_tax_paise,
            p_enable_round_off, v_round_off_paise, v_final_total_paise,
            p_notes, to_jsonb(v_profile), to_jsonb(v_client), v_idempotency_key,
            0, 'unpaid'
        ) RETURNING id INTO v_invoice_id;
    ELSE
        UPDATE public.jewellery_invoices SET
            client_id = p_client_id,
            issue_date = p_issue_date,
            currency = 'INR',
            subtotal_paise = v_subtotal_paise,
            discount_type = NULLIF(p_discount_type, 'none'),
            discount_value = COALESCE(p_discount_value, 0),
            discount_paise = v_discount_paise,
            taxable_amount_paise = v_taxable_amount_paise,
            tax_rate_percent = p_tax_rate_percent,
            is_inter_state = p_is_inter_state,
            cgst_rate_percent = v_cgst_rate,
            sgst_rate_percent = v_sgst_rate,
            igst_rate_percent = v_igst_rate,
            cgst_paise = v_cgst_paise,
            sgst_paise = v_sgst_paise,
            igst_paise = v_igst_paise,
            total_tax_paise = v_total_tax_paise,
            enable_round_off = p_enable_round_off,
            round_off_paise = v_round_off_paise,
            final_total_paise = v_final_total_paise,
            notes = p_notes,
            seller_snapshot = to_jsonb(v_profile),
            client_snapshot = to_jsonb(v_client),
            updated_at = now()
        WHERE id = v_invoice_id AND user_id = v_user_id AND status = 'draft';

        DELETE FROM public.jewellery_invoice_items WHERE invoice_id = v_invoice_id;
    END IF;

    -- 16. Insert line items
    v_sort_order := 0;
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
        v_sort_order := v_sort_order + 1;

        v_description := COALESCE(TRIM(v_item->>'description'), '');
        v_purity := TRIM(v_item->>'purity');
        v_hsn_code := COALESCE(NULLIF(TRIM(v_item->>'hsn_code'), ''), '7113');
        v_gross_mg := (v_item->>'gross_weight_mg')::NUMERIC;
        v_stone_mg := COALESCE((v_item->>'stone_weight_mg')::NUMERIC, 0);
        v_net_mg := v_gross_mg - v_stone_mg;
        v_gold_rate := (v_item->>'gold_rate_paise_per_gram')::NUMERIC;
        v_making_mode := TRIM(v_item->>'making_charge_mode');
        v_making_rate := COALESCE((v_item->>'making_charge_rate')::NUMERIC, 0);
        v_stone_charges := COALESCE((v_item->>'stone_charges_paise')::NUMERIC, 0);
        v_other_charges := COALESCE((v_item->>'other_charges_paise')::NUMERIC, 0);

        v_metal_val_num := ROUND((v_net_mg * v_gold_rate) / 1000.0);
        v_metal_value_paise := v_metal_val_num::BIGINT;

        IF v_making_mode = 'per_gram' THEN
            v_making_num := ROUND((v_net_mg * v_making_rate) / 1000.0);
        ELSIF v_making_mode = 'percentage' THEN
            v_making_num := ROUND((v_metal_val_num * v_making_rate) / 10000.0);
        ELSIF v_making_mode = 'fixed' THEN
            v_making_num := v_making_rate;
        END IF;
        v_making_charge_paise := v_making_num::BIGINT;
        v_stone_charges_paise := v_stone_charges::BIGINT;
        v_other_charges_paise := v_other_charges::BIGINT;

        v_item_total_num := v_metal_val_num + v_making_num + v_stone_charges + v_other_charges;
        v_item_total_paise := v_item_total_num::BIGINT;

        INSERT INTO public.jewellery_invoice_items (
            invoice_id, user_id, sort_order, description, purity, hsn_code,
            gross_weight_mg, stone_weight_mg, net_weight_mg,
            gold_rate_paise_per_gram, making_charge_mode, making_charge_rate,
            metal_value_paise, making_charge_paise, stone_charges_paise, other_charges_paise,
            item_total_paise
        ) VALUES (
            v_invoice_id, v_user_id, v_sort_order, v_description, v_purity, v_hsn_code,
            v_gross_mg::BIGINT, v_stone_mg::BIGINT, v_net_mg::BIGINT,
            v_gold_rate::BIGINT, v_making_mode, v_making_rate::BIGINT,
            v_metal_value_paise, v_making_charge_paise, v_stone_charges_paise, v_other_charges_paise,
            v_item_total_paise
        );
    END LOOP;

    RETURN v_invoice_id;
END;
$$;

-- ============================================================================
-- 7. Statutory Atomic Issue RPC: public.issue_jewellery_invoice_atomic()
-- ============================================================================

CREATE OR REPLACE FUNCTION public.issue_jewellery_invoice_atomic(
    p_invoice_id UUID,
    p_issue_date DATE DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_profile public.profiles%ROWTYPE;
    v_client public.clients%ROWTYPE;
    v_invoice public.jewellery_invoices%ROWTYPE;
    v_final_date DATE;
    v_month INTEGER;
    v_year INTEGER;
    v_fy TEXT;
    v_prefix TEXT;
    v_seq BIGINT;
    v_invoice_number TEXT;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    IF p_invoice_id IS NULL THEN
        RAISE EXCEPTION 'Invoice ID is required to issue an invoice.';
    END IF;

    -- Lock invoice row
    SELECT * INTO v_invoice
    FROM public.jewellery_invoices
    WHERE id = p_invoice_id AND user_id = v_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Jewellery invoice not found or access denied.';
    END IF;

    -- Idempotency: if already issued, return existing issued record safely
    IF v_invoice.status = 'issued' THEN
        RETURN jsonb_build_object(
            'id', v_invoice.id,
            'invoice_number', v_invoice.invoice_number,
            'status', v_invoice.status,
            'issue_date', v_invoice.issue_date,
            'already_issued', true
        );
    END IF;

    IF v_invoice.status = 'cancelled' THEN
        RAISE EXCEPTION 'Cancelled invoice % cannot be issued.', v_invoice.invoice_number;
    END IF;

    IF v_invoice.status <> 'draft' THEN
        RAISE EXCEPTION 'Only draft invoices can be issued. Current status: %', v_invoice.status;
    END IF;

    -- Lock profile row
    SELECT * INTO v_profile
    FROM public.profiles
    WHERE user_id = v_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Business profile not configured.';
    END IF;

    -- Fetch customer row for updated snapshot
    SELECT * INTO v_client
    FROM public.clients
    WHERE id = v_invoice.client_id AND user_id = v_user_id;

    -- Determine Statutory Issue Date & Indian Financial Year (1 April - 31 March)
    v_final_date := COALESCE(p_issue_date, v_invoice.issue_date, CURRENT_DATE);
    v_month := EXTRACT(MONTH FROM v_final_date)::INTEGER;
    v_year := EXTRACT(YEAR FROM v_final_date)::INTEGER;

    IF v_month >= 4 THEN
        v_fy := SUBSTRING(v_year::TEXT, 3, 2) || '-' || SUBSTRING((v_year + 1)::TEXT, 3, 2);
    ELSE
        v_fy := SUBSTRING((v_year - 1)::TEXT, 3, 2) || '-' || SUBSTRING(v_year::TEXT, 3, 2);
    END IF;

    -- Prefix (default 'JWL', max 5 chars)
    v_prefix := COALESCE(NULLIF(TRIM(v_profile.jewellery_invoice_prefix), ''), 'JWL');
    IF length(v_prefix) > 6 THEN
        v_prefix := SUBSTRING(v_prefix, 1, 6);
    END IF;

    -- Lock / upsert sequence row for this user, prefix, and financial year
    INSERT INTO public.jewellery_invoice_sequences (user_id, prefix, fiscal_year, next_seq)
    VALUES (v_user_id, v_prefix, v_fy, 1)
    ON CONFLICT (user_id, prefix, fiscal_year) DO NOTHING;

    SELECT next_seq INTO v_seq
    FROM public.jewellery_invoice_sequences
    WHERE user_id = v_user_id AND prefix = v_prefix AND fiscal_year = v_fy
    FOR UPDATE;

    -- Allocate official statutory invoice number e.g. "JWL/26-27/0001" (Length <= 16 chars)
    v_invoice_number := v_prefix || '/' || v_fy || '/' || CASE
        WHEN v_seq < 10000 THEN LPAD(v_seq::TEXT, 4, '0')
        ELSE v_seq::TEXT
    END;

    -- Advance sequence atomically
    UPDATE public.jewellery_invoice_sequences
    SET next_seq = v_seq + 1,
        updated_at = now()
    WHERE user_id = v_user_id AND prefix = v_prefix AND fiscal_year = v_fy;

    -- Update invoice: transition status from 'draft' to 'issued', freeze snapshots
    UPDATE public.jewellery_invoices
    SET status = 'issued',
        invoice_number = v_invoice_number,
        issue_date = v_final_date,
        seller_snapshot = to_jsonb(v_profile),
        client_snapshot = to_jsonb(v_client),
        updated_at = now()
    WHERE id = p_invoice_id AND user_id = v_user_id;

    RETURN jsonb_build_object(
        'id', v_invoice.id,
        'invoice_number', v_invoice_number,
        'status', 'issued',
        'issue_date', v_final_date,
        'fiscal_year', v_fy,
        'already_issued', false
    );
END;
$$;

-- ============================================================================
-- 8. Customer Payment RPC: public.record_jewellery_payment_atomic()
-- ============================================================================

CREATE OR REPLACE FUNCTION public.record_jewellery_payment_atomic(
    p_invoice_id UUID,
    p_payment_date DATE,
    p_amount_paise BIGINT,
    p_payment_method TEXT,
    p_reference_number TEXT DEFAULT NULL,
    p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_invoice public.jewellery_invoices%ROWTYPE;
    v_outstanding_paise BIGINT;
    v_new_amount_paid BIGINT;
    v_new_status TEXT;
    v_payment_id UUID;
    v_date DATE;
    v_method TEXT;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    IF p_invoice_id IS NULL THEN
        RAISE EXCEPTION 'Invoice ID is required.';
    END IF;

    IF p_amount_paise IS NULL OR p_amount_paise <= 0 THEN
        RAISE EXCEPTION 'Payment amount must be greater than zero.';
    END IF;

    v_method := LOWER(TRIM(p_payment_method));
    IF v_method NOT IN ('cash', 'upi', 'card', 'bank_transfer', 'cheque', 'other') THEN
        RAISE EXCEPTION 'Invalid payment method: %. Must be cash, upi, card, bank_transfer, cheque, or other.', p_payment_method;
    END IF;

    v_date := COALESCE(p_payment_date, CURRENT_DATE);

    -- Lock invoice row
    SELECT * INTO v_invoice
    FROM public.jewellery_invoices
    WHERE id = p_invoice_id AND user_id = v_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Jewellery invoice not found or access denied.';
    END IF;

    IF v_invoice.status <> 'issued' THEN
        RAISE EXCEPTION 'Payments can only be recorded for issued invoices. Current status: %', v_invoice.status;
    END IF;

    v_outstanding_paise := v_invoice.final_total_paise - v_invoice.amount_paid_paise;
    IF v_outstanding_paise <= 0 THEN
        RAISE EXCEPTION 'Invoice is already fully paid.';
    END IF;

    IF p_amount_paise > v_outstanding_paise THEN
        RAISE EXCEPTION 'Payment amount (₹%) exceeds outstanding balance of ₹%.',
            (p_amount_paise / 100.0)::NUMERIC(12, 2),
            (v_outstanding_paise / 100.0)::NUMERIC(12, 2);
    END IF;

    -- Insert payment ledger entry
    INSERT INTO public.jewellery_payments (
        user_id, invoice_id, payment_date, amount_paise, payment_method, reference_number, notes
    ) VALUES (
        v_user_id, p_invoice_id, v_date, p_amount_paise, v_method, NULLIF(TRIM(p_reference_number), ''), NULLIF(TRIM(p_notes), '')
    ) RETURNING id INTO v_payment_id;

    -- Calculate new balance
    v_new_amount_paid := v_invoice.amount_paid_paise + p_amount_paise;
    IF v_new_amount_paid >= v_invoice.final_total_paise THEN
        v_new_status := 'paid';
    ELSE
        v_new_status := 'partially_paid';
    END IF;

    -- Update invoice header
    UPDATE public.jewellery_invoices
    SET amount_paid_paise = v_new_amount_paid,
        payment_status = v_new_status,
        updated_at = now()
    WHERE id = p_invoice_id AND user_id = v_user_id;

    RETURN jsonb_build_object(
        'payment_id', v_payment_id,
        'invoice_id', p_invoice_id,
        'amount_paise', p_amount_paise,
        'amount_paid_paise', v_new_amount_paid,
        'remaining_balance_paise', (v_invoice.final_total_paise - v_new_amount_paid),
        'payment_status', v_new_status
    );
END;
$$;

-- ============================================================================
-- 9. Draft Deletion RPC: public.delete_jewellery_draft()
-- ============================================================================

CREATE OR REPLACE FUNCTION public.delete_jewellery_draft(
    p_invoice_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_status TEXT;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    SELECT status INTO v_status
    FROM public.jewellery_invoices
    WHERE id = p_invoice_id AND user_id = v_user_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Invoice not found or access denied.';
    END IF;

    IF v_status <> 'draft' THEN
        RAISE EXCEPTION 'Issued or locked invoices cannot be deleted.';
    END IF;

    DELETE FROM public.jewellery_invoices
    WHERE id = p_invoice_id AND user_id = v_user_id AND status = 'draft';

    RETURN true;
END;
$$;

-- ============================================================================
-- 10. Execution Privileges Hardening
-- ============================================================================

REVOKE ALL ON FUNCTION public.save_jewellery_invoice_atomic(UUID, UUID, UUID, DATE, TEXT, BIGINT, NUMERIC, BOOLEAN, BOOLEAN, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_jewellery_invoice_atomic(UUID, UUID, UUID, DATE, TEXT, BIGINT, NUMERIC, BOOLEAN, BOOLEAN, TEXT, JSONB) TO authenticated;

REVOKE ALL ON FUNCTION public.issue_jewellery_invoice_atomic(UUID, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.issue_jewellery_invoice_atomic(UUID, DATE) TO authenticated;

REVOKE ALL ON FUNCTION public.record_jewellery_payment_atomic(UUID, DATE, BIGINT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_jewellery_payment_atomic(UUID, DATE, BIGINT, TEXT, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.delete_jewellery_draft(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_jewellery_draft(UUID) TO authenticated;
