-- Migration 003: Atomic Invoice Creation & Calculation RPC
-- Safely generates invoice numbers, computes authoritative totals, snapshots seller/client, and inserts line items atomically.

CREATE OR REPLACE FUNCTION public.save_invoice_atomic(
    p_invoice_id UUID,          -- NULL for create new invoice; UUID for edit existing draft
    p_client_id UUID,
    p_issue_date DATE,
    p_due_date DATE,
    p_currency TEXT,
    p_discount_type TEXT,
    p_discount_value BIGINT,
    p_tax_rate NUMERIC,
    p_notes TEXT,
    p_target_status TEXT,       -- 'draft' or 'sent'
    p_line_items JSONB          -- array of objects: [{"description": "Dev", "quantity": 10, "unit_price": 5000}]
)
RETURNS UUID AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_profile public.profiles%ROWTYPE;
    v_client public.clients%ROWTYPE;
    v_invoice_number TEXT;
    v_subtotal BIGINT := 0;
    v_discount_amount BIGINT := 0;
    v_taxable_amount BIGINT := 0;
    v_tax_amount BIGINT := 0;
    v_total BIGINT := 0;
    v_invoice_id UUID;
    v_item JSONB;
    v_line_qty NUMERIC;
    v_line_price BIGINT;
    v_line_total BIGINT;
    v_order INT := 0;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    IF p_target_status NOT IN ('draft', 'sent') THEN
        RAISE EXCEPTION 'Invalid target status. Must be draft or sent.';
    END IF;

    IF p_due_date < p_issue_date THEN
        RAISE EXCEPTION 'Due date cannot be earlier than issue date.';
    END IF;

    -- 1. Lock profile row for this user to guarantee sequential invoice numbering under concurrency
    SELECT * INTO v_profile 
    FROM public.profiles 
    WHERE user_id = v_user_id 
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Business profile must be configured before creating invoices.';
    END IF;

    -- 2. Verify client belongs to this user
    SELECT * INTO v_client 
    FROM public.clients 
    WHERE id = p_client_id AND user_id = v_user_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Invalid client selected.';
    END IF;

    -- 3. Calculate line items and subtotal using trusted server arithmetic
    IF jsonb_array_length(p_line_items) = 0 THEN
        RAISE EXCEPTION 'Invoice must contain at least one line item.';
    END IF;

    FOR v_item IN SELECT * FROM jsonb_array_elements(p_line_items) LOOP
        v_line_qty := (v_item->>'quantity')::NUMERIC;
        v_line_price := (v_item->>'unit_price')::BIGINT;
        
        IF v_line_qty IS NULL OR v_line_qty <= 0 THEN
            RAISE EXCEPTION 'Line item quantity must be greater than zero.';
        END IF;
        IF v_line_price IS NULL OR v_line_price < 0 THEN
            RAISE EXCEPTION 'Line item price cannot be negative.';
        END IF;

        -- Half-up rounding on line total: quantity * unit_price
        v_line_total := ROUND(v_line_qty * v_line_price);
        v_subtotal := v_subtotal + v_line_total;
    END LOOP;

    -- 4. Calculate invoice-level discount
    IF p_discount_type = 'percentage' THEN
        IF p_discount_value < 0 OR p_discount_value > 10000 THEN
            RAISE EXCEPTION 'Percentage discount must be between 0 and 10000 basis points (0-100%%).';
        END IF;
        v_discount_amount := ROUND((v_subtotal * p_discount_value) / 10000.0);
    ELSIF p_discount_type = 'fixed' THEN
        IF p_discount_value < 0 THEN
            RAISE EXCEPTION 'Fixed discount cannot be negative.';
        END IF;
        v_discount_amount := LEAST(p_discount_value, v_subtotal);
    ELSE
        v_discount_amount := 0;
    END IF;

    v_taxable_amount := v_subtotal - v_discount_amount;

    -- 5. Calculate tax
    IF p_tax_rate > 0 THEN
        IF p_tax_rate > 100 THEN
            RAISE EXCEPTION 'Tax rate cannot exceed 100%%.';
        END IF;
        v_tax_amount := ROUND((v_taxable_amount * p_tax_rate) / 100.0);
    ELSE
        v_tax_amount := 0;
    END IF;

    v_total := v_taxable_amount + v_tax_amount;

    -- 6. Allocate invoice number if new invoice
    IF p_invoice_id IS NULL THEN
        v_invoice_number := v_profile.invoice_prefix || '-' || LPAD(v_profile.next_invoice_seq::TEXT, 4, '0');
        
        -- Increment sequence in profile
        UPDATE public.profiles 
        SET next_invoice_seq = next_invoice_seq + 1, updated_at = now()
        WHERE user_id = v_user_id;

        -- Insert invoice header with snapshots
        INSERT INTO public.invoices (
            user_id, client_id, invoice_number, status, issue_date, due_date,
            currency, discount_type, discount_value, tax_rate, subtotal,
            discount_amount, tax_amount, total, notes,
            seller_snapshot, client_snapshot
        ) VALUES (
            v_user_id, p_client_id, v_invoice_number, p_target_status, p_issue_date, p_due_date,
            p_currency, p_discount_type, COALESCE(p_discount_value, 0), p_tax_rate, v_subtotal,
            v_discount_amount, v_tax_amount, v_total, p_notes,
            to_jsonb(v_profile), to_jsonb(v_client)
        ) RETURNING id INTO v_invoice_id;

    ELSE
        -- Editing existing draft
        SELECT id, invoice_number INTO v_invoice_id, v_invoice_number
        FROM public.invoices 
        WHERE id = p_invoice_id AND user_id = v_user_id AND status = 'draft';

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Draft invoice not found or cannot be modified.';
        END IF;

        UPDATE public.invoices SET
            client_id = p_client_id,
            issue_date = p_issue_date,
            due_date = p_due_date,
            currency = p_currency,
            discount_type = p_discount_type,
            discount_value = COALESCE(p_discount_value, 0),
            tax_rate = p_tax_rate,
            subtotal = v_subtotal,
            discount_amount = v_discount_amount,
            tax_amount = v_tax_amount,
            total = v_total,
            notes = p_notes,
            status = p_target_status,
            seller_snapshot = to_jsonb(v_profile),
            client_snapshot = to_jsonb(v_client),
            updated_at = now()
        WHERE id = v_invoice_id;

        -- Remove existing line items for draft replacement
        DELETE FROM public.line_items WHERE invoice_id = v_invoice_id;
    END IF;

    -- 7. Insert line items
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_line_items) LOOP
        v_order := v_order + 1;
        v_line_qty := (v_item->>'quantity')::NUMERIC;
        v_line_price := (v_item->>'unit_price')::BIGINT;
        v_line_total := ROUND(v_line_qty * v_line_price);

        INSERT INTO public.line_items (
            invoice_id, sort_order, description, quantity, unit_price, line_total
        ) VALUES (
            v_invoice_id, v_order, TRIM(v_item->>'description'), v_line_qty, v_line_price, v_line_total
        );
    END LOOP;

    RETURN v_invoice_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';

