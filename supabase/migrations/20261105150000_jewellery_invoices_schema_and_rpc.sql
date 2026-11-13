-- Migration: 20261105150000_jewellery_invoices_schema_and_rpc.sql
-- JewelleryDesk Persistence Schema & Atomic Draft Save RPC
-- 1. Extends profiles with dedicated jewellery invoice prefix and sequential counter
-- 2. Creates jewellery_invoices and jewellery_invoice_items tables with strict integrity constraints
-- 3. Implements draft/locked immutability triggers protecting issued and cancelled invoices
-- 4. Enables Row Level Security (RLS) restricting direct table access to SELECT only
-- 5. Implements public.save_jewellery_invoice_atomic() RPC with authoritative server-side recalculation

-- ============================================================================
-- 1. Extend profiles for dedicated Jewellery Invoice Numbering
-- ============================================================================

ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS jewellery_invoice_prefix TEXT NOT NULL DEFAULT 'JWL',
    ADD COLUMN IF NOT EXISTS next_jewellery_invoice_seq BIGINT NOT NULL DEFAULT 1;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_profiles_jewellery_seq'
    ) THEN
        ALTER TABLE public.profiles
            ADD CONSTRAINT chk_profiles_jewellery_seq CHECK (next_jewellery_invoice_seq >= 1);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_profiles_jewellery_prefix'
    ) THEN
        ALTER TABLE public.profiles
            ADD CONSTRAINT chk_profiles_jewellery_prefix CHECK (length(trim(jewellery_invoice_prefix)) > 0);
    END IF;
END $$;

-- ============================================================================
-- 2. Create jewellery_invoices (Invoice Header)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.jewellery_invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    client_id UUID NOT NULL,
    invoice_number TEXT NOT NULL,
    idempotency_key UUID NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'issued', 'cancelled')),
    issue_date DATE NOT NULL,
    due_date DATE,
    currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),

    -- Financial Breakdown (all monetary amounts in integer paise)
    subtotal_paise BIGINT NOT NULL CHECK (subtotal_paise >= 0),
    discount_type TEXT CHECK (discount_type IS NULL OR discount_type IN ('percentage', 'fixed')),
    discount_value BIGINT NOT NULL DEFAULT 0 CHECK (
        (discount_type IS NULL AND discount_value = 0) OR
        (discount_type = 'percentage' AND discount_value >= 0 AND discount_value <= 10000) OR
        (discount_type = 'fixed' AND discount_value >= 0)
    ),
    discount_paise BIGINT NOT NULL DEFAULT 0 CHECK (discount_paise >= 0 AND discount_paise <= subtotal_paise),
    taxable_amount_paise BIGINT NOT NULL CHECK (taxable_amount_paise >= 0),
    tax_rate_percent NUMERIC(5, 2) NOT NULL DEFAULT 3.00 CHECK (tax_rate_percent >= 0.00 AND tax_rate_percent <= 100.00),
    is_inter_state BOOLEAN NOT NULL DEFAULT false,

    -- GST Split
    cgst_rate_percent NUMERIC(5, 2) NOT NULL DEFAULT 0.00 CHECK (cgst_rate_percent >= 0.00 AND cgst_rate_percent <= 100.00),
    sgst_rate_percent NUMERIC(5, 2) NOT NULL DEFAULT 0.00 CHECK (sgst_rate_percent >= 0.00 AND sgst_rate_percent <= 100.00),
    igst_rate_percent NUMERIC(5, 2) NOT NULL DEFAULT 0.00 CHECK (igst_rate_percent >= 0.00 AND igst_rate_percent <= 100.00),
    cgst_paise BIGINT NOT NULL DEFAULT 0 CHECK (cgst_paise >= 0),
    sgst_paise BIGINT NOT NULL DEFAULT 0 CHECK (sgst_paise >= 0),
    igst_paise BIGINT NOT NULL DEFAULT 0 CHECK (igst_paise >= 0),
    total_tax_paise BIGINT NOT NULL DEFAULT 0 CHECK (total_tax_paise >= 0),

    -- Cash Round-Off & Final Total
    enable_round_off BOOLEAN NOT NULL DEFAULT false,
    round_off_paise BIGINT NOT NULL DEFAULT 0,
    final_total_paise BIGINT NOT NULL CHECK (final_total_paise >= 0),

    notes TEXT,
    seller_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
    client_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- Constraints
    CONSTRAINT uq_jewellery_invoices_user_number UNIQUE (user_id, invoice_number),
    CONSTRAINT uq_jewellery_invoices_id_user UNIQUE (id, user_id),
    CONSTRAINT uq_jewellery_invoices_user_idempotency UNIQUE (user_id, idempotency_key),
    CONSTRAINT fk_jewellery_invoices_client FOREIGN KEY (client_id, user_id)
        REFERENCES public.clients(id, user_id) ON DELETE RESTRICT,
    CONSTRAINT chk_jewellery_invoices_due_date CHECK (due_date IS NULL OR due_date >= issue_date),
    CONSTRAINT chk_jewellery_invoices_taxable CHECK (taxable_amount_paise = subtotal_paise - discount_paise),
    CONSTRAINT chk_jewellery_invoices_tax_sum CHECK (total_tax_paise = cgst_paise + sgst_paise + igst_paise),
    CONSTRAINT chk_jewellery_invoices_final_total CHECK (final_total_paise = taxable_amount_paise + total_tax_paise + round_off_paise),
    CONSTRAINT chk_jewellery_invoices_tax_split CHECK (
        (is_inter_state = true AND cgst_paise = 0 AND sgst_paise = 0 AND cgst_rate_percent = 0.00 AND sgst_rate_percent = 0.00) OR
        (is_inter_state = false AND igst_paise = 0 AND igst_rate_percent = 0.00)
    )
);

CREATE INDEX IF NOT EXISTS idx_jewellery_invoices_user_status ON public.jewellery_invoices(user_id, status);
CREATE INDEX IF NOT EXISTS idx_jewellery_invoices_user_client ON public.jewellery_invoices(user_id, client_id);
CREATE INDEX IF NOT EXISTS idx_jewellery_invoices_issue_date ON public.jewellery_invoices(user_id, issue_date DESC);
CREATE INDEX IF NOT EXISTS idx_jewellery_invoices_created_at ON public.jewellery_invoices(user_id, created_at DESC);

-- ============================================================================
-- 3. Create jewellery_invoice_items (Line Items)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.jewellery_invoice_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id UUID NOT NULL,
    user_id UUID NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    description TEXT NOT NULL DEFAULT '',
    purity TEXT NOT NULL CHECK (purity IN ('24K', '22K', '18K', '14K')),

    -- Weights (integer milligrams: 1 g = 1,000 mg)
    gross_weight_mg BIGINT NOT NULL CHECK (gross_weight_mg > 0),
    stone_weight_mg BIGINT NOT NULL DEFAULT 0 CHECK (stone_weight_mg >= 0),
    net_weight_mg BIGINT NOT NULL CHECK (net_weight_mg > 0),

    -- Rates & Modes
    gold_rate_paise_per_gram BIGINT NOT NULL CHECK (gold_rate_paise_per_gram > 0),
    making_charge_mode TEXT NOT NULL CHECK (making_charge_mode IN ('per_gram', 'percentage', 'fixed')),
    making_charge_rate BIGINT NOT NULL DEFAULT 0 CHECK (making_charge_rate >= 0),

    -- Financial Breakdown (integer paise)
    metal_value_paise BIGINT NOT NULL CHECK (metal_value_paise >= 0),
    making_charge_paise BIGINT NOT NULL DEFAULT 0 CHECK (making_charge_paise >= 0),
    stone_charges_paise BIGINT NOT NULL DEFAULT 0 CHECK (stone_charges_paise >= 0),
    other_charges_paise BIGINT NOT NULL DEFAULT 0 CHECK (other_charges_paise >= 0),
    item_total_paise BIGINT NOT NULL CHECK (item_total_paise >= 0),

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- Multi-tenant composite foreign key
    CONSTRAINT fk_jewellery_items_invoice FOREIGN KEY (invoice_id, user_id)
        REFERENCES public.jewellery_invoices(id, user_id) ON DELETE CASCADE,
    CONSTRAINT chk_jewellery_weights CHECK (gross_weight_mg > stone_weight_mg AND net_weight_mg = gross_weight_mg - stone_weight_mg),
    CONSTRAINT chk_jewellery_item_total CHECK (item_total_paise = metal_value_paise + making_charge_paise + stone_charges_paise + other_charges_paise)
);

CREATE INDEX IF NOT EXISTS idx_jewellery_items_invoice_id ON public.jewellery_invoice_items(invoice_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_jewellery_items_user_id ON public.jewellery_invoice_items(user_id);

-- ============================================================================
-- 4. Immutability Triggers (Lock Issued & Cancelled Invoices)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.check_jewellery_invoice_immutability()
RETURNS TRIGGER AS $$
BEGIN
    -- Block any modification if status is 'issued' or 'cancelled'
    IF OLD.status IN ('issued', 'cancelled') THEN
        RAISE EXCEPTION 'Jewellery invoice % is locked (%) and cannot be modified.', OLD.invoice_number, OLD.status;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_protect_jewellery_invoices ON public.jewellery_invoices;
CREATE TRIGGER trg_protect_jewellery_invoices
BEFORE UPDATE ON public.jewellery_invoices
FOR EACH ROW EXECUTE FUNCTION public.check_jewellery_invoice_immutability();

CREATE OR REPLACE FUNCTION public.check_jewellery_invoice_delete()
RETURNS TRIGGER AS $$
BEGIN
    IF OLD.status IN ('issued', 'cancelled') THEN
        RAISE EXCEPTION 'Jewellery invoice % is locked (%) and cannot be deleted.', OLD.invoice_number, OLD.status;
    END IF;
    RETURN OLD;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_protect_jewellery_invoices_delete ON public.jewellery_invoices;
CREATE TRIGGER trg_protect_jewellery_invoices_delete
BEFORE DELETE ON public.jewellery_invoices
FOR EACH ROW EXECUTE FUNCTION public.check_jewellery_invoice_delete();

-- Protect items: covers INSERT, UPDATE, and DELETE on items belonging to locked invoices
CREATE OR REPLACE FUNCTION public.check_jewellery_item_immutability()
RETURNS TRIGGER AS $$
DECLARE
    v_status TEXT;
BEGIN
    IF TG_OP = 'INSERT' THEN
        SELECT status INTO v_status
        FROM public.jewellery_invoices
        WHERE id = NEW.invoice_id;

        IF v_status IN ('issued', 'cancelled') THEN
            RAISE EXCEPTION 'Cannot modify items of a locked jewellery invoice.';
        END IF;

        RETURN NEW;

    ELSIF TG_OP = 'DELETE' THEN
        SELECT status INTO v_status
        FROM public.jewellery_invoices
        WHERE id = OLD.invoice_id;

        IF v_status IN ('issued', 'cancelled') THEN
            RAISE EXCEPTION 'Cannot modify items of a locked jewellery invoice.';
        END IF;

        RETURN OLD;

    ELSIF TG_OP = 'UPDATE' THEN
        -- Check OLD parent invoice
        SELECT status INTO v_status
        FROM public.jewellery_invoices
        WHERE id = OLD.invoice_id;

        IF v_status IN ('issued', 'cancelled') THEN
            RAISE EXCEPTION 'Cannot modify items of a locked jewellery invoice.';
        END IF;

        -- Check NEW parent invoice
        SELECT status INTO v_status
        FROM public.jewellery_invoices
        WHERE id = NEW.invoice_id;

        IF v_status IN ('issued', 'cancelled') THEN
            RAISE EXCEPTION 'Cannot modify items of a locked jewellery invoice.';
        END IF;

        RETURN NEW;
    END IF;

    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_protect_jewellery_items ON public.jewellery_invoice_items;
CREATE TRIGGER trg_protect_jewellery_items
BEFORE INSERT OR UPDATE OR DELETE ON public.jewellery_invoice_items
FOR EACH ROW EXECUTE FUNCTION public.check_jewellery_item_immutability();

-- ============================================================================
-- 5. Row Level Security (RLS) & Direct-Write Access Restrictions
-- ============================================================================

ALTER TABLE public.jewellery_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.jewellery_invoice_items ENABLE ROW LEVEL SECURITY;

-- SELECT policies: Authenticated users can view only their own records
DROP POLICY IF EXISTS "Users can view own jewellery invoices" ON public.jewellery_invoices;
CREATE POLICY "Users can view own jewellery invoices"
    ON public.jewellery_invoices FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view own jewellery invoice items" ON public.jewellery_invoice_items;
CREATE POLICY "Users can view own jewellery invoice items"
    ON public.jewellery_invoice_items FOR SELECT
    USING (auth.uid() = user_id);

-- Explicitly revoke direct financial-table writes from all roles
REVOKE ALL PRIVILEGES ON TABLE public.jewellery_invoices
FROM PUBLIC, anon, authenticated;

REVOKE ALL PRIVILEGES ON TABLE public.jewellery_invoice_items
FROM PUBLIC, anon, authenticated;

-- Grant SELECT only to authenticated users
GRANT SELECT ON public.jewellery_invoices TO authenticated;
GRANT SELECT ON public.jewellery_invoice_items TO authenticated;

-- ============================================================================
-- 6. Atomic Draft Save RPC: public.save_jewellery_invoice_atomic()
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
    v_invoice_number TEXT;
    v_idempotency_key UUID;
    v_invoice_prefix TEXT;
    v_invoice_seq BIGINT;

    -- Item calculation variables
    v_item JSONB;
    v_sort_order INTEGER := 0;
    v_description TEXT;
    v_purity TEXT;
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

    -- Bill calculation variables (using NUMERIC for all intermediate arithmetic)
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

    -- JavaScript safe integer ceiling: 2^53 - 1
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

    -- 5. Tax rate validation (provisional rate)
    IF p_tax_rate_percent IS NULL OR p_tax_rate_percent < 0 OR p_tax_rate_percent > 100 THEN
        RAISE EXCEPTION 'Tax rate must be between 0 and 100%%.';
    END IF;

    -- 6. Items array validation
    IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'Invoice must contain at least one jewellery item.';
    END IF;

    -- 7. Lock the profile row for sequential numbering under concurrency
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
        -- New draft creation: p_idempotency_key is mandatory
        IF p_idempotency_key IS NULL THEN
            RAISE EXCEPTION 'Idempotency key is required for new draft creation.';
        END IF;

        -- Always check if an invoice with this idempotency key already exists for this user
        SELECT id INTO v_existing_id
        FROM public.jewellery_invoices
        WHERE user_id = v_user_id AND idempotency_key = p_idempotency_key;

        IF FOUND THEN
            RETURN v_existing_id;
        END IF;

        v_idempotency_key := p_idempotency_key;

        -- Allocate unique jewellery invoice number using dedicated sequence
        -- Padded to at least 4 digits without truncating numbers >= 10000
        v_invoice_prefix := COALESCE(NULLIF(TRIM(v_profile.jewellery_invoice_prefix), ''), 'JWL');
        v_invoice_seq := COALESCE(v_profile.next_jewellery_invoice_seq, 1);
        v_invoice_number := v_invoice_prefix || '-' || CASE
            WHEN v_invoice_seq < 10000 THEN LPAD(v_invoice_seq::TEXT, 4, '0')
            ELSE v_invoice_seq::TEXT
        END;

        -- Increment sequence in profile
        UPDATE public.profiles
        SET next_jewellery_invoice_seq = v_invoice_seq + 1,
            updated_at = now()
        WHERE user_id = v_user_id;

    ELSE
        -- Update existing draft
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
        v_invoice_number := v_invoice.invoice_number;
        v_idempotency_key := v_invoice.idempotency_key; -- preserve original idempotency key
    END IF;

    -- 10. First pass: Validate each item and calculate subtotal using NUMERIC arithmetic
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
        v_sort_order := v_sort_order + 1;

        -- Reset intermediate variables at start of iteration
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
        v_metal_value_paise := NULL;
        v_making_charge_paise := NULL;
        v_stone_charges_paise := NULL;
        v_other_charges_paise := NULL;
        v_item_total_paise := NULL;

        -- Ensure item is a JSON object
        IF jsonb_typeof(v_item) <> 'object' THEN
            RAISE EXCEPTION 'Each jewellery item must be a JSON object.';
        END IF;

        -- Purity validation (explicit NULL check before testing allowed values)
        IF v_item->>'purity' IS NULL OR TRIM(v_item->>'purity') = '' THEN
            RAISE EXCEPTION 'Item purity is required.';
        END IF;
        v_purity := TRIM(v_item->>'purity');
        IF v_purity NOT IN ('24K', '22K', '18K', '14K') THEN
            RAISE EXCEPTION 'Invalid purity: %. Must be 24K, 22K, 18K, or 14K.', v_purity;
        END IF;

        -- Weights validation
        IF v_item->>'gross_weight_mg' IS NULL THEN
            RAISE EXCEPTION 'Gross weight is required.';
        END IF;
        v_gross_mg := (v_item->>'gross_weight_mg')::NUMERIC;
        IF v_gross_mg IS NULL OR v_gross_mg <= 0 OR v_gross_mg <> ROUND(v_gross_mg) THEN
            RAISE EXCEPTION 'Gross weight must be a positive integer in milligrams.';
        END IF;
        IF v_gross_mg > c_max_safe_integer THEN
            RAISE EXCEPTION 'Gross weight exceeds maximum safe integer limit.';
        END IF;

        v_stone_mg := COALESCE((v_item->>'stone_weight_mg')::NUMERIC, 0);
        IF v_stone_mg < 0 OR v_stone_mg <> ROUND(v_stone_mg) THEN
            RAISE EXCEPTION 'Stone weight must be a non-negative integer in milligrams.';
        END IF;
        IF v_stone_mg > c_max_safe_integer THEN
            RAISE EXCEPTION 'Stone weight exceeds maximum safe integer limit.';
        END IF;

        IF v_stone_mg >= v_gross_mg THEN
            RAISE EXCEPTION 'Stone weight cannot exceed or equal gross weight.';
        END IF;

        v_net_mg := v_gross_mg - v_stone_mg;
        IF v_net_mg <= 0 OR v_net_mg <> ROUND(v_net_mg) OR v_net_mg > c_max_safe_integer THEN
            RAISE EXCEPTION 'Net metal weight must be a positive safe integer in milligrams.';
        END IF;

        -- Gold rate validation
        IF v_item->>'gold_rate_paise_per_gram' IS NULL THEN
            RAISE EXCEPTION 'Gold rate is required.';
        END IF;
        v_gold_rate := (v_item->>'gold_rate_paise_per_gram')::NUMERIC;
        IF v_gold_rate IS NULL OR v_gold_rate <= 0 OR v_gold_rate <> ROUND(v_gold_rate) THEN
            RAISE EXCEPTION 'Gold rate must be a positive integer in paise per gram.';
        END IF;
        IF v_gold_rate > c_max_safe_integer THEN
            RAISE EXCEPTION 'Gold rate exceeds maximum safe integer limit.';
        END IF;

        -- Making charge mode validation (explicit NULL check before testing allowed values)
        IF v_item->>'making_charge_mode' IS NULL OR TRIM(v_item->>'making_charge_mode') = '' THEN
            RAISE EXCEPTION 'Making charge mode is required.';
        END IF;
        v_making_mode := TRIM(v_item->>'making_charge_mode');
        IF v_making_mode NOT IN ('per_gram', 'percentage', 'fixed') THEN
            RAISE EXCEPTION 'Invalid making charge mode: %. Must be per_gram, percentage, or fixed.', v_making_mode;
        END IF;

        v_making_rate := COALESCE((v_item->>'making_charge_rate')::NUMERIC, 0);
        IF v_making_rate < 0 OR v_making_rate <> ROUND(v_making_rate) THEN
            RAISE EXCEPTION 'Making charge rate must be a non-negative integer.';
        END IF;
        IF v_making_rate > c_max_safe_integer THEN
            RAISE EXCEPTION 'Making charge rate exceeds maximum safe integer limit.';
        END IF;

        v_stone_charges := COALESCE((v_item->>'stone_charges_paise')::NUMERIC, 0);
        IF v_stone_charges < 0 OR v_stone_charges <> ROUND(v_stone_charges) THEN
            RAISE EXCEPTION 'Stone charges must be a non-negative integer in paise.';
        END IF;
        IF v_stone_charges > c_max_safe_integer THEN
            RAISE EXCEPTION 'Stone charges exceed maximum safe integer limit.';
        END IF;

        v_other_charges := COALESCE((v_item->>'other_charges_paise')::NUMERIC, 0);
        IF v_other_charges < 0 OR v_other_charges <> ROUND(v_other_charges) THEN
            RAISE EXCEPTION 'Other charges must be a non-negative integer in paise.';
        END IF;
        IF v_other_charges > c_max_safe_integer THEN
            RAISE EXCEPTION 'Other charges exceed maximum safe integer limit.';
        END IF;

        -- Metal value: ROUND((net_weight_mg * gold_rate) / 1000) using NUMERIC
        v_metal_val_num := ROUND((v_net_mg * v_gold_rate) / 1000.0);
        IF v_metal_val_num IS NULL OR v_metal_val_num < 0 OR v_metal_val_num <> ROUND(v_metal_val_num) OR v_metal_val_num > c_max_safe_integer THEN
            RAISE EXCEPTION 'Metal value calculation exceeds maximum safe integer limit.';
        END IF;
        v_metal_value_paise := v_metal_val_num::BIGINT;

        -- Making charge calculation according to mode (v_making_num explicitly set)
        IF v_making_mode = 'per_gram' THEN
            v_making_num := ROUND((v_net_mg * v_making_rate) / 1000.0);
        ELSIF v_making_mode = 'percentage' THEN
            v_making_num := ROUND((v_metal_val_num * v_making_rate) / 10000.0);
        ELSIF v_making_mode = 'fixed' THEN
            v_making_num := v_making_rate;
        ELSE
            RAISE EXCEPTION 'Invalid making charge mode: %.', v_making_mode;
        END IF;

        IF v_making_num IS NULL OR v_making_num < 0 OR v_making_num <> ROUND(v_making_num) OR v_making_num > c_max_safe_integer THEN
            RAISE EXCEPTION 'Making charge calculation exceeds maximum safe integer limit.';
        END IF;
        v_making_charge_paise := v_making_num::BIGINT;

        v_stone_charges_paise := v_stone_charges::BIGINT;
        v_other_charges_paise := v_other_charges::BIGINT;

        -- Item total calculation using NUMERIC intermediate
        v_item_total_num := v_metal_val_num + v_making_num + v_stone_charges + v_other_charges;
        IF v_item_total_num IS NULL OR v_item_total_num < 0 OR v_item_total_num <> ROUND(v_item_total_num) OR v_item_total_num > c_max_safe_integer THEN
            RAISE EXCEPTION 'Item total exceeds maximum safe integer limit.';
        END IF;
        v_item_total_paise := v_item_total_num::BIGINT;

        -- Subtotal accumulation using NUMERIC intermediate
        v_subtotal_num := v_subtotal_num + v_item_total_num;
        IF v_subtotal_num IS NULL OR v_subtotal_num < 0 OR v_subtotal_num <> ROUND(v_subtotal_num) OR v_subtotal_num > c_max_safe_integer THEN
            RAISE EXCEPTION 'Subtotal exceeds maximum safe integer limit.';
        END IF;
    END LOOP;

    v_subtotal_paise := v_subtotal_num::BIGINT;

    -- 11. Invoice-level discount calculation (applied once to subtotal using NUMERIC)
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

    -- 12. Taxable amount using NUMERIC
    v_taxable_amount_num := v_subtotal_num - v_discount_num;
    IF v_taxable_amount_num IS NULL OR v_taxable_amount_num < 0 OR v_taxable_amount_num <> ROUND(v_taxable_amount_num) OR v_taxable_amount_num > c_max_safe_integer THEN
        RAISE EXCEPTION 'Taxable amount calculation exceeds safe integer limit.';
    END IF;
    v_taxable_amount_paise := v_taxable_amount_num::BIGINT;

    -- 13. GST calculation (CGST + SGST split or IGST) using NUMERIC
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

    IF v_cgst_num < 0 OR v_cgst_num <> ROUND(v_cgst_num) OR v_cgst_num > c_max_safe_integer OR
       v_sgst_num < 0 OR v_sgst_num <> ROUND(v_sgst_num) OR v_sgst_num > c_max_safe_integer OR
       v_igst_num < 0 OR v_igst_num <> ROUND(v_igst_num) OR v_igst_num > c_max_safe_integer OR
       v_total_tax_num < 0 OR v_total_tax_num <> ROUND(v_total_tax_num) OR v_total_tax_num > c_max_safe_integer THEN
        RAISE EXCEPTION 'Tax calculation exceeds safe integer limit.';
    END IF;

    v_cgst_paise := v_cgst_num::BIGINT;
    v_sgst_paise := v_sgst_num::BIGINT;
    v_igst_paise := v_igst_num::BIGINT;
    v_total_tax_paise := v_total_tax_num::BIGINT;

    -- 14. Exact total and cash round-off to nearest rupee (100 paise) using NUMERIC
    v_exact_total_num := v_taxable_amount_num + v_total_tax_num;
    IF v_exact_total_num IS NULL OR v_exact_total_num < 0 OR v_exact_total_num <> ROUND(v_exact_total_num) OR v_exact_total_num > c_max_safe_integer THEN
        RAISE EXCEPTION 'Exact total exceeds safe integer limit.';
    END IF;
    v_exact_total_paise := v_exact_total_num::BIGINT;

    IF p_enable_round_off THEN
        v_rounded_rupees := ROUND(v_exact_total_num / 100.0);
        v_final_total_num := v_rounded_rupees * 100.0;
        v_round_off_num := v_final_total_num - v_exact_total_num;
    ELSE
        v_round_off_num := 0;
        v_final_total_num := v_exact_total_num;
    END IF;

    IF v_final_total_num IS NULL OR v_final_total_num < 0 OR v_final_total_num <> ROUND(v_final_total_num) OR v_final_total_num > c_max_safe_integer THEN
        RAISE EXCEPTION 'Final bill total exceeds safe integer limit.';
    END IF;
    IF v_round_off_num IS NULL OR v_round_off_num <> ROUND(v_round_off_num) OR abs(v_round_off_num) > c_max_safe_integer THEN
        RAISE EXCEPTION 'Round off calculation exceeds safe integer limit.';
    END IF;

    v_final_total_paise := v_final_total_num::BIGINT;
    v_round_off_paise := v_round_off_num::BIGINT;

    -- 15. Save header: Insert new draft or update existing draft
    -- For new draft: due_date is kept NULL (UI does not collect it)
    -- For existing draft: original due_date and idempotency_key are preserved
    IF p_invoice_id IS NULL THEN
        INSERT INTO public.jewellery_invoices (
            user_id, client_id, invoice_number, status, issue_date, due_date,
            currency, subtotal_paise, discount_type, discount_value, discount_paise,
            taxable_amount_paise, tax_rate_percent, is_inter_state,
            cgst_rate_percent, sgst_rate_percent, igst_rate_percent,
            cgst_paise, sgst_paise, igst_paise, total_tax_paise,
            enable_round_off, round_off_paise, final_total_paise,
            notes, seller_snapshot, client_snapshot, idempotency_key
        ) VALUES (
            v_user_id, p_client_id, v_invoice_number, 'draft', p_issue_date, NULL,
            'INR', v_subtotal_paise, NULLIF(p_discount_type, 'none'), COALESCE(p_discount_value, 0), v_discount_paise,
            v_taxable_amount_paise, p_tax_rate_percent, p_is_inter_state,
            v_cgst_rate, v_sgst_rate, v_igst_rate,
            v_cgst_paise, v_sgst_paise, v_igst_paise, v_total_tax_paise,
            p_enable_round_off, v_round_off_paise, v_final_total_paise,
            p_notes, to_jsonb(v_profile), to_jsonb(v_client), v_idempotency_key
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

        -- Remove existing items for draft replacement
        DELETE FROM public.jewellery_invoice_items WHERE invoice_id = v_invoice_id;
    END IF;

    -- 16. Second pass: Insert recalculated line items
    v_sort_order := 0;
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
        v_sort_order := v_sort_order + 1;

        -- Reset intermediate variables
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
        v_metal_value_paise := NULL;
        v_making_charge_paise := NULL;
        v_stone_charges_paise := NULL;
        v_other_charges_paise := NULL;
        v_item_total_paise := NULL;

        v_description := COALESCE(TRIM(v_item->>'description'), '');
        v_purity := TRIM(v_item->>'purity');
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
            invoice_id, user_id, sort_order, description, purity,
            gross_weight_mg, stone_weight_mg, net_weight_mg,
            gold_rate_paise_per_gram, making_charge_mode, making_charge_rate,
            metal_value_paise, making_charge_paise, stone_charges_paise, other_charges_paise,
            item_total_paise
        ) VALUES (
            v_invoice_id, v_user_id, v_sort_order, v_description, v_purity,
            v_gross_mg::BIGINT, v_stone_mg::BIGINT, v_net_mg::BIGINT,
            v_gold_rate::BIGINT, v_making_mode, v_making_rate::BIGINT,
            v_metal_value_paise, v_making_charge_paise, v_stone_charges_paise, v_other_charges_paise,
            v_item_total_paise
        );
    END LOOP;

    RETURN v_invoice_id;
END;
$$;

-- Function Execution Privileges
REVOKE ALL ON FUNCTION public.save_jewellery_invoice_atomic(
    UUID, UUID, UUID, DATE, TEXT, BIGINT, NUMERIC, BOOLEAN, BOOLEAN, TEXT, JSONB
) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.save_jewellery_invoice_atomic(
    UUID, UUID, UUID, DATE, TEXT, BIGINT, NUMERIC, BOOLEAN, BOOLEAN, TEXT, JSONB
) FROM anon;

GRANT EXECUTE ON FUNCTION public.save_jewellery_invoice_atomic(
    UUID, UUID, UUID, DATE, TEXT, BIGINT, NUMERIC, BOOLEAN, BOOLEAN, TEXT, JSONB
) TO authenticated;
