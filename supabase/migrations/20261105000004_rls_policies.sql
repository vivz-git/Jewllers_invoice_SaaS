-- Migration 004: Row Level Security (RLS) & Permissions
-- Enforces strict multi-tenant isolation so users can never view, mutate, or delete another user's records.

-- 1. Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.line_items ENABLE ROW LEVEL SECURITY;

-- 2. Grant table and schema usage to authenticated users
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.clients TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.invoices TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.line_items TO authenticated;
REVOKE ALL ON FUNCTION public.save_invoice_atomic(
    UUID, UUID, DATE, DATE, TEXT, TEXT, BIGINT, NUMERIC, TEXT, TEXT, JSONB
) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.save_invoice_atomic(
    UUID, UUID, DATE, DATE, TEXT, TEXT, BIGINT, NUMERIC, TEXT, TEXT, JSONB
) FROM anon;

GRANT EXECUTE ON FUNCTION public.save_invoice_atomic(
    UUID, UUID, DATE, DATE, TEXT, TEXT, BIGINT, NUMERIC, TEXT, TEXT, JSONB
) TO authenticated;

-- 3. Profiles Policies
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile"
    ON public.profiles FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile"
    ON public.profiles FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
    ON public.profiles FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- 4. Clients Policies
DROP POLICY IF EXISTS "Users can view own clients" ON public.clients;
CREATE POLICY "Users can view own clients"
    ON public.clients FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own clients" ON public.clients;
CREATE POLICY "Users can insert own clients"
    ON public.clients FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own clients" ON public.clients;
CREATE POLICY "Users can update own clients"
    ON public.clients FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own clients" ON public.clients;
CREATE POLICY "Users can delete own clients"
    ON public.clients FOR DELETE
    USING (auth.uid() = user_id);

-- 5. Invoices Policies
DROP POLICY IF EXISTS "Users can view own invoices" ON public.invoices;
CREATE POLICY "Users can view own invoices"
    ON public.invoices FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own invoices" ON public.invoices;
CREATE POLICY "Users can insert own invoices"
    ON public.invoices FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own invoices" ON public.invoices;
CREATE POLICY "Users can update own invoices"
    ON public.invoices FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own invoices" ON public.invoices;
CREATE POLICY "Users can delete own invoices"
    ON public.invoices FOR DELETE
    USING (auth.uid() = user_id);

-- 6. Line Items Policies (Secured via invoices relationship)
DROP POLICY IF EXISTS "Users can view own line items" ON public.line_items;
CREATE POLICY "Users can view own line items"
    ON public.line_items FOR SELECT
    USING (EXISTS (
        SELECT 1 FROM public.invoices 
        WHERE invoices.id = line_items.invoice_id AND invoices.user_id = auth.uid()
    ));

DROP POLICY IF EXISTS "Users can insert own line items" ON public.line_items;
CREATE POLICY "Users can insert own line items"
    ON public.line_items FOR INSERT
    WITH CHECK (EXISTS (
        SELECT 1 FROM public.invoices 
        WHERE invoices.id = line_items.invoice_id AND invoices.user_id = auth.uid()
    ));

DROP POLICY IF EXISTS "Users can update own line items" ON public.line_items;
CREATE POLICY "Users can update own line items"
    ON public.line_items FOR UPDATE
    USING (EXISTS (
        SELECT 1 FROM public.invoices 
        WHERE invoices.id = line_items.invoice_id AND invoices.user_id = auth.uid()
    ));

DROP POLICY IF EXISTS "Users can delete own line items" ON public.line_items;
CREATE POLICY "Users can delete own line items"
    ON public.line_items FOR DELETE
    USING (EXISTS (
        SELECT 1 FROM public.invoices 
        WHERE invoices.id = line_items.invoice_id AND invoices.user_id = auth.uid()
    ));

