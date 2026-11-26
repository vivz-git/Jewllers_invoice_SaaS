import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../config/supabase.js';
import { useAuth } from './useAuth.jsx';

export function useJewelleryInvoices(filters = {}) {
  const { user } = useAuth();
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const { status, clientId, search } = filters;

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
        .from('jewellery_invoices')
        .select(`
          *,
          client:clients!fk_jewellery_invoices_client (
            id,
            name,
            phone,
            email,
            gstin,
            city,
            state
          )
        `)
        .order('created_at', { ascending: false });

      if (status && status !== 'all') {
        if (status === 'draft' || status === 'issued' || status === 'cancelled') {
          query = query.eq('status', status);
        } else if (status === 'unpaid' || status === 'partially_paid' || status === 'paid') {
          query = query.eq('status', 'issued').eq('payment_status', status);
        }
      }

      if (clientId) {
        query = query.eq('client_id', clientId);
      }

      const { data, error: fetchErr } = await query;
      if (fetchErr) throw fetchErr;

      setInvoices(data || []);
    } catch (err) {
      console.error('Error fetching jewellery invoices:', err);
      setError(err.message || 'Failed to fetch jewellery invoices');
    } finally {
      setLoading(false);
    }
  }, [user, status, clientId]);

  useEffect(() => {
    fetchInvoices();
  }, [fetchInvoices]);

  const getJewelleryInvoiceById = async (id) => {
    if (!user) throw new Error('Not authenticated');

    const { data, error: fetchErr } = await supabase
      .from('jewellery_invoices')
      .select(`
        *,
        client:clients!fk_jewellery_invoices_client (*),
        items:jewellery_invoice_items (*),
        payments:jewellery_payments (*)
      `)
      .eq('id', id)
      .single();

    if (fetchErr) throw fetchErr;

    if (data) {
      if (Array.isArray(data.items)) {
        data.items.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
      }
      if (Array.isArray(data.payments)) {
        data.payments.sort((a, b) => new Date(b.payment_date) - new Date(a.payment_date) || new Date(b.created_at) - new Date(a.created_at));
      }
    }

    return data;
  };

  /**
   * Saves or updates a draft invoice atomically via public.save_jewellery_invoice_atomic()
   */
  const saveDraft = async (payload) => {
    if (!user) throw new Error('Not authenticated');

    // Ensure idempotency key exists
    const idempotencyKey = payload.idempotency_key || crypto.randomUUID();

    const { data: invoiceId, error: saveErr } = await supabase.rpc('save_jewellery_invoice_atomic', {
      p_invoice_id: payload.id || null,
      p_idempotency_key: idempotencyKey,
      p_client_id: payload.client_id,
      p_issue_date: payload.issue_date,
      p_discount_type: payload.discount_type || null,
      p_discount_value: payload.discount_value || 0,
      p_tax_rate_percent: payload.tax_rate_percent !== undefined ? payload.tax_rate_percent : 3.0,
      p_is_inter_state: Boolean(payload.is_inter_state),
      p_enable_round_off: Boolean(payload.enable_round_off),
      p_notes: payload.notes || null,
      p_items: payload.items,
    });

    if (saveErr) throw saveErr;

    await fetchInvoices();
    return invoiceId;
  };

  /**
   * Finalizes and issues a draft invoice atomically with sequential statutory number
   */
  const issueInvoice = async (invoiceId, issueDate = null) => {
    if (!user) throw new Error('Not authenticated');

    const { data, error: issueErr } = await supabase.rpc('issue_jewellery_invoice_atomic', {
      p_invoice_id: invoiceId,
      p_issue_date: issueDate || null,
    });

    if (issueErr) throw issueErr;

    await fetchInvoices();
    return data;
  };

  /**
   * Records a customer payment atomically against an issued invoice
   */
  const recordPayment = async ({
    invoiceId,
    paymentDate,
    amountPaise,
    paymentMethod,
    referenceNumber,
    notes,
  }) => {
    if (!user) throw new Error('Not authenticated');

    const { data, error: payErr } = await supabase.rpc('record_jewellery_payment_atomic', {
      p_invoice_id: invoiceId,
      p_payment_date: paymentDate,
      p_amount_paise: amountPaise,
      p_payment_method: paymentMethod,
      p_reference_number: referenceNumber || null,
      p_notes: notes || null,
    });

    if (payErr) throw payErr;

    await fetchInvoices();
    return data;
  };

  /**
   * Deletes a draft invoice
   */
  const deleteDraft = async (invoiceId) => {
    if (!user) throw new Error('Not authenticated');

    const { data, error: delErr } = await supabase.rpc('delete_jewellery_draft', {
      p_invoice_id: invoiceId,
    });

    if (delErr) throw delErr;

    await fetchInvoices();
    return data;
  };

  return {
    invoices,
    loading,
    error,
    fetchInvoices,
    getJewelleryInvoiceById,
    saveDraft,
    issueInvoice,
    recordPayment,
    deleteDraft,
  };
}
