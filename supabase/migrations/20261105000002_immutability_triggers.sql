-- Migration 002: Immutability Triggers
-- Protects issued invoices (sent or paid) from unauthorized modification or deletion.

CREATE OR REPLACE FUNCTION public.check_invoice_immutability()
RETURNS TRIGGER AS $$
BEGIN
    -- Allow transition from 'sent' to 'paid'
    IF OLD.status = 'sent' AND NEW.status = 'paid' THEN
        -- Only status, payment_date, and updated_at can change
        IF (OLD.subtotal <> NEW.subtotal OR 
            OLD.total <> NEW.total OR 
            OLD.tax_amount <> NEW.tax_amount OR
            OLD.discount_amount <> NEW.discount_amount OR
            OLD.invoice_number <> NEW.invoice_number OR 
            OLD.currency <> NEW.currency OR
            OLD.seller_snapshot <> NEW.seller_snapshot OR
            OLD.client_snapshot <> NEW.client_snapshot) THEN
            RAISE EXCEPTION 'Cannot alter financial terms or historical snapshots of an issued invoice.';
        END IF;
        RETURN NEW;
    END IF;

    -- Block any other update if status is 'sent' or 'paid'
    IF OLD.status IN ('sent', 'paid') THEN
        RAISE EXCEPTION 'Invoice % is locked (%) and cannot be modified.', OLD.invoice_number, OLD.status;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_protect_issued_invoices ON public.invoices;
CREATE TRIGGER trg_protect_issued_invoices
BEFORE UPDATE ON public.invoices
FOR EACH ROW EXECUTE FUNCTION public.check_invoice_immutability();

CREATE OR REPLACE FUNCTION public.check_invoice_delete()
RETURNS TRIGGER AS $$
BEGIN
    IF OLD.status IN ('sent', 'paid') THEN
        RAISE EXCEPTION 'Invoice % is locked (%) and cannot be deleted.', OLD.invoice_number, OLD.status;
    END IF;
    RETURN OLD;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_protect_issued_invoices_delete ON public.invoices;
CREATE TRIGGER trg_protect_issued_invoices_delete
BEFORE DELETE ON public.invoices
FOR EACH ROW EXECUTE FUNCTION public.check_invoice_delete();

