-- Migration 005: RPC Security Hardening & INR Currency Defaults
-- 1. Hardens save_invoice_atomic by locking its search_path to the empty string
-- 2. Restricts function execute privileges from PUBLIC and anon, granting to authenticated
-- 3. Sets default currency to INR for new profiles and new invoices without affecting existing data

-- 1. Harden save_invoice_atomic search_path
-- Keeps SECURITY DEFINER and locks search_path = '' to prevent search-path hijacking.
-- All database tables and non-system objects in the function body are schema-qualified.
ALTER FUNCTION public.save_invoice_atomic(
    UUID, UUID, DATE, DATE, TEXT, TEXT, BIGINT, NUMERIC, TEXT, TEXT, JSONB
) SET search_path = '';

-- 2. Restrict execute permissions
-- Revoke default PUBLIC and anon execution permissions, explicitly granting to authenticated users
REVOKE ALL ON FUNCTION public.save_invoice_atomic(
    UUID, UUID, DATE, DATE, TEXT, TEXT, BIGINT, NUMERIC, TEXT, TEXT, JSONB
) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.save_invoice_atomic(
    UUID, UUID, DATE, DATE, TEXT, TEXT, BIGINT, NUMERIC, TEXT, TEXT, JSONB
) FROM anon;

GRANT EXECUTE ON FUNCTION public.save_invoice_atomic(
    UUID, UUID, DATE, DATE, TEXT, TEXT, BIGINT, NUMERIC, TEXT, TEXT, JSONB
) TO authenticated;

-- 3. Update database defaults to INR for new rows
ALTER TABLE public.profiles ALTER COLUMN default_currency SET DEFAULT 'INR';
ALTER TABLE public.invoices ALTER COLUMN currency SET DEFAULT 'INR';
