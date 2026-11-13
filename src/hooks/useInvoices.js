import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../config/supabase.js';
import { useAuth } from './useAuth.jsx';
import { isInvoiceOverdue } from '../lib/dates.js';

export function useInvoices(filters = {}) {
  const { user } = useAuth();
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchInvoices = useCallback(async () => {
    if (!user) {
      setInvoices([]);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      let query = supabase
        .from('invoices')
        .select(`
          *,
          clients (
            id,
            name,
            email
          )
        `)
        .order('created_at', { ascending: false });

      if (filters.clientId) {
        query = query.eq('client_id', filters.clientId);
      }

      const { data, error: fetchErr } = await query;
      if (fetchErr) throw fetchErr;

      // Augment invoices with dynamic is_overdue flag
      const processed = (data || []).map((inv) => ({
        ...inv,
        is_overdue: isInvoiceOverdue(inv),
      }));

      // Apply in-memory status filter if 'overdue' is selected
      if (filters.status === 'overdue') {
        setInvoices(processed.filter((inv) => inv.is_overdue));
      } else if (filters.status && filters.status !== 'all') {
        setInvoices(processed.filter((inv) => inv.status === filters.status));
      } else {
        setInvoices(processed);
      }
    } catch (err) {
      console.error('Error fetching invoices:', err);
      setError(err.message || 'Failed to fetch invoices');
    } finally {
      setLoading(false);
    }
  }, [user, filters.status, filters.clientId]);

  useEffect(() => {
    fetchInvoices();
  }, [fetchInvoices]);

  /**
   * Fetches full invoice by ID including its line items.
   */
  const getInvoiceById = async (id) => {
    if (!user) throw new Error('Not authenticated');

    const { data: invoice, error: invErr } = await supabase
      .from('invoices')
      .select(`
        *,
        clients (
          id,
          name,
          email,
          phone,
          address_line1,
          city,
          state,
          country
        ),
        line_items (*)
      `)
      .eq('id', id)
      .single();

    if (invErr) throw invErr;

    // Sort line items by sort_order
    const sortedItems = (invoice.line_items || []).sort(
      (a, b) => (a.sort_order || 0) - (b.sort_order || 0)
    );

    return {
      ...invoice,
      line_items: sortedItems,
      is_overdue: isInvoiceOverdue(invoice),
    };
  };

  /**
   * Authoritative save invoice via PostgreSQL RPC transaction.
   */
  const saveInvoiceAtomic = async (payload) => {
    if (!user) throw new Error('Not authenticated');

    const { data: invoiceId, error: rpcErr } = await supabase.rpc(
      'save_invoice_atomic',
      {
        p_invoice_id: payload.invoice_id || null,
        p_client_id: payload.client_id,
        p_issue_date: payload.issue_date,
        p_due_date: payload.due_date,
        p_currency: payload.currency || 'INR',
        p_discount_type: payload.discount_type || null,
        p_discount_value: payload.discount_value || 0,
        p_tax_rate: payload.tax_rate || 0,
        p_notes: payload.notes || null,
        p_target_status: payload.target_status || 'draft',
        p_line_items: payload.line_items || [],
      }
    );

    if (rpcErr) throw rpcErr;
    await fetchInvoices();
    return invoiceId;
  };

  /**
   * Marks a sent invoice as paid.
   */
  const markInvoicePaid = async (id, paymentDate) => {
    if (!user) throw new Error('Not authenticated');

    const { error: updateErr } = await supabase
      .from('invoices')
      .update({
        status: 'paid',
        payment_date: paymentDate || new Date().toISOString().split('T')[0],
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('status', 'sent');

    if (updateErr) throw updateErr;
    await fetchInvoices();
  };

  /**
   * Deletes a draft invoice.
   */
  const deleteDraft = async (id) => {
    if (!user) throw new Error('Not authenticated');

    const { error: deleteErr } = await supabase
      .from('invoices')
      .delete()
      .eq('id', id)
      .eq('status', 'draft');

    if (deleteErr) throw deleteErr;
    setInvoices((prev) => prev.filter((inv) => inv.id !== id));
  };

  return {
    invoices,
    loading,
    error,
    refreshInvoices: fetchInvoices,
    getInvoiceById,
    saveInvoiceAtomic,
    markInvoicePaid,
    deleteDraft,
  };
}

