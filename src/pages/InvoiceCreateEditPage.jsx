import React, { useState, useEffect } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.jsx';
import { useClients } from '../hooks/useClients.js';
import { useProfile } from '../hooks/useProfile.js';
import { useInvoices } from '../hooks/useInvoices.js';
import {
  calculateInvoiceTotals,
  toMinorUnits,
  toMajorUnits,
  formatCurrency,
  getCurrencyDecimals,
} from '../lib/calculations.js';
import { getLocalTodayString } from '../lib/dates.js';
import {
  Plus,
  Trash2,
  Save,
  Send,
  ArrowLeft,
  AlertCircle,
  Loader2,
  Calendar,
  User,
  DollarSign,
  FileText,
} from 'lucide-react';

export default function InvoiceCreateEditPage() {
  const { id } = useParams(); // If present, editing draft
  const navigate = useNavigate();
  const { user } = useAuth();
  const { clients, loading: clientsLoading } = useClients();
  const { profile, loading: profileLoading } = useProfile();
  const { getInvoiceById, saveInvoiceAtomic } = useInvoices();

  const [loadingInvoice, setLoadingInvoice] = useState(Boolean(id));
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Form state
  const [clientId, setClientId] = useState('');
  const [issueDate, setIssueDate] = useState(getLocalTodayString());
  const [dueDate, setDueDate] = useState(getLocalTodayString());
  const [currency, setCurrency] = useState('USD');
  const [discountType, setDiscountType] = useState('none'); // 'none', 'percentage', 'fixed'
  const [discountInput, setDiscountInput] = useState(''); // e.g. "10" for 10%, or "25.00" for fixed
  const [taxRateInput, setTaxRateInput] = useState('0.00');
  const [notes, setNotes] = useState('');
  const [lineItems, setLineItems] = useState([
    { id: '1', description: '', quantity: '1', unitPriceInput: '' },
  ]);

  // Initialize currency and tax from profile for new invoice
  useEffect(() => {
    if (profile && !id) {
      if (profile.default_currency) setCurrency(profile.default_currency);
      if (profile.default_tax_rate !== undefined) setTaxRateInput(String(profile.default_tax_rate));
    }
  }, [profile, id]);

  // Load existing draft if editing
  useEffect(() => {
    if (!id) return;

    let mounted = true;
    async function loadDraft() {
      try {
        setLoadingInvoice(true);
        const inv = await getInvoiceById(id);

        if (!mounted) return;

        if (inv.status !== 'draft') {
          setErrorMessage('Only draft invoices can be edited. This invoice is locked.');
          return;
        }

        setClientId(inv.client_id || '');
        setIssueDate(inv.issue_date);
        setDueDate(inv.due_date);
        setCurrency(inv.currency || 'USD');
        setTaxRateInput(String(inv.tax_rate || '0.00'));
        setNotes(inv.notes || '');

        if (inv.discount_type === 'percentage') {
          setDiscountType('percentage');
          setDiscountInput(String((inv.discount_value || 0) / 100)); // basis points to %
        } else if (inv.discount_type === 'fixed') {
          setDiscountType('fixed');
          setDiscountInput(String(toMajorUnits(inv.discount_value || 0, inv.currency)));
        } else {
          setDiscountType('none');
          setDiscountInput('');
        }

        if (inv.line_items && inv.line_items.length > 0) {
          setLineItems(
            inv.line_items.map((item) => ({
              id: item.id,
              description: item.description,
              quantity: String(item.quantity),
              unitPriceInput: String(toMajorUnits(item.unit_price, inv.currency)),
            }))
          );
        }
      } catch (err) {
        if (mounted) {
          setErrorMessage(err.message || 'Failed to load invoice draft.');
        }
      } finally {
        if (mounted) setLoadingInvoice(false);
      }
    }

    loadDraft();
    return () => {
      mounted = false;
    };
  }, [id]);

  // Convert line items to calculation format (minor units)
  const calcLineItems = lineItems.map((item) => ({
    quantity: parseFloat(item.quantity) || 0,
    unit_price: toMinorUnits(item.unitPriceInput || 0, currency),
  }));

  // Calculate discount value for math engine
  let calcDiscountValue = 0;
  if (discountType === 'percentage') {
    // Convert percentage to basis points (e.g. 10% -> 1000)
    calcDiscountValue = Math.round((parseFloat(discountInput) || 0) * 100);
  } else if (discountType === 'fixed') {
    calcDiscountValue = toMinorUnits(discountInput || 0, currency);
  }

  // Live client-side preview calculations
  const totals = calculateInvoiceTotals({
    lineItems: calcLineItems,
    discountType: discountType === 'none' ? null : discountType,
    discountValue: calcDiscountValue,
    taxRate: parseFloat(taxRateInput) || 0,
  });

  // Line item handlers
  const handleAddLineItem = () => {
    setLineItems((prev) => [
      ...prev,
      { id: String(Date.now()), description: '', quantity: '1', unitPriceInput: '' },
    ]);
  };

  const handleRemoveLineItem = (index) => {
    if (lineItems.length === 1) return; // keep at least one row
    setLineItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleLineItemChange = (index, field, value) => {
    setLineItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    );
  };

  const handleSubmit = async (targetStatus) => {
    setErrorMessage('');

    if (!clientId) {
      setErrorMessage('Please select a client for this invoice.');
      return;
    }

    if (dueDate < issueDate) {
      setErrorMessage('Due date cannot be earlier than issue date.');
      return;
    }

    // Validate line items
    for (let i = 0; i < lineItems.length; i++) {
      const item = lineItems[i];
      if (!item.description.trim()) {
        setErrorMessage(`Line item #${i + 1} requires a description.`);
        return;
      }
      const qty = parseFloat(item.quantity);
      if (isNaN(qty) || qty <= 0) {
        setErrorMessage(`Line item #${i + 1} quantity must be greater than zero.`);
        return;
      }
      const price = parseFloat(item.unitPriceInput);
      if (isNaN(price) || price < 0) {
        setErrorMessage(`Line item #${i + 1} unit price cannot be negative.`);
        return;
      }
    }

    try {
      setSubmitting(true);

      const payload = {
        invoice_id: id || null,
        client_id: clientId,
        issue_date: issueDate,
        due_date: dueDate,
        currency,
        discount_type: discountType === 'none' ? null : discountType,
        discount_value: calcDiscountValue,
        tax_rate: parseFloat(taxRateInput) || 0,
        notes: notes.trim() || null,
        target_status: targetStatus,
        line_items: lineItems.map((item) => ({
          description: item.description.trim(),
          quantity: parseFloat(item.quantity),
          unit_price: toMinorUnits(item.unitPriceInput, currency),
        })),
      };

      const savedId = await saveInvoiceAtomic(payload);
      navigate(`/invoices/${savedId}`);
    } catch (err) {
      console.error('Invoice save error:', err);
      setErrorMessage(err.message || 'Failed to save invoice.');
    } finally {
      setSubmitting(false);
    }
  };

  if (profileLoading || clientsLoading || loadingInvoice) {
    return (
      <div className="flex flex-col items-center justify-center p-16">
        <Loader2 className="w-8 h-8 text-indigo-600 animate-spin mb-3" />
        <p className="text-sm text-slate-500">Preparing invoice form...</p>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Top Navigation */}
      <div className="flex items-center justify-between">
        <Link
          to="/invoices"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Invoices</span>
        </Link>
        <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
          {id ? 'Editing Draft' : 'New Invoice'}
        </span>
      </div>

      {/* Error Alert */}
      {errorMessage && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-3">
          <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Invoice Editor Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-8">
        {/* Header Block: Client & Dates */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Client Selection */}
          <div className="md:col-span-1">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <User className="w-4 h-4 text-slate-400" />
              <span>Client <strong className="text-red-500">*</strong></span>
            </label>
            {clients.length === 0 ? (
              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-800">
                No clients found.{' '}
                <Link to="/clients" className="font-semibold underline">
                  Create a client
                </Link>{' '}
                first.
              </div>
            ) : (
              <select
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 bg-white"
              >
                <option value="">-- Choose a Client --</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.email ? `(${c.email})` : ''}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Dates */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-slate-400" />
              <span>Issue Date</span>
            </label>
            <input
              type="date"
              value={issueDate}
              onChange={(e) => setIssueDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-slate-400" />
              <span>Due Date</span>
            </label>
            <input
              type="date"
              value={dueDate}
              min={issueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600"
            />
          </div>
        </div>

        {/* Currency Display Info */}
        <div className="flex items-center justify-between p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <DollarSign className="w-4 h-4 text-slate-400" />
            <span>Currency: <strong>{currency}</strong> ({getCurrencyDecimals(currency)} minor unit decimals)</span>
          </div>
          <span className="text-slate-400">Configured in Business Profile</span>
        </div>

        {/* Line Items Section */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-slate-900">Line Items</h2>
            <button
              type="button"
              onClick={handleAddLineItem}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Item</span>
            </button>
          </div>

          <div className="space-y-3">
            <div className="hidden sm:grid sm:grid-cols-12 gap-3 px-3 text-xs font-semibold text-slate-400 uppercase">
              <div className="col-span-6">Description</div>
              <div className="col-span-2 text-right">Quantity</div>
              <div className="col-span-2 text-right">Unit Price</div>
              <div className="col-span-2 text-right">Amount</div>
            </div>

            {lineItems.map((item, index) => {
              const lineAmount = totals.lineTotals[index] || 0;
              return (
                <div
                  key={item.id}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center bg-slate-50/60 p-3 sm:p-2 rounded-xl border border-slate-200/60"
                >
                  <div className="sm:col-span-6">
                    <input
                      type="text"
                      placeholder="e.g. Website development (hours)"
                      value={item.description}
                      onChange={(e) => handleLineItemChange(index, 'description', e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 bg-white"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      placeholder="Qty"
                      value={item.quantity}
                      onChange={(e) => handleLineItemChange(index, 'quantity', e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 bg-white sm:text-right"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <input
                      type="number"
                      step="any"
                      min="0"
                      placeholder="Price"
                      value={item.unitPriceInput}
                      onChange={(e) => handleLineItemChange(index, 'unitPriceInput', e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 bg-white sm:text-right"
                    />
                  </div>

                  <div className="sm:col-span-2 flex items-center justify-between sm:justify-end gap-2">
                    <span className="font-semibold text-sm text-slate-800">
                      {formatCurrency(lineAmount, currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveLineItem(index)}
                      disabled={lineItems.length === 1}
                      className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg disabled:opacity-30 cursor-pointer"
                      title="Remove row"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom Section: Notes & Summary */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-6 border-t border-slate-100">
          {/* Notes & Discounts / Taxes Controls */}
          <div className="lg:col-span-7 space-y-5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Notes & Payment Terms
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Payment due via wire transfer within 14 days. Thank you!"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Discount control */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Invoice-Level Discount
                </label>
                <div className="flex gap-2">
                  <select
                    value={discountType}
                    onChange={(e) => {
                      setDiscountType(e.target.value);
                      if (e.target.value === 'none') setDiscountInput('');
                    }}
                    className="px-2.5 py-2 rounded-xl border border-slate-300 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    <option value="none">None</option>
                    <option value="percentage">% Percent</option>
                    <option value="fixed">Fixed ({currency})</option>
                  </select>
                  {discountType !== 'none' && (
                    <input
                      type="number"
                      step="any"
                      min="0"
                      placeholder={discountType === 'percentage' ? '10%' : '50.00'}
                      value={discountInput}
                      onChange={(e) => setDiscountInput(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                  )}
                </div>
              </div>

              {/* Tax control */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Tax Rate (%)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  value={taxRateInput}
                  onChange={(e) => setTaxRateInput(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>
          </div>

          {/* Totals Summary Panel */}
          <div className="lg:col-span-5 bg-slate-50 rounded-2xl p-5 border border-slate-200/80 space-y-3">
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
              Calculation Summary
            </h3>

            <div className="flex justify-between text-sm text-slate-600">
              <span>Subtotal:</span>
              <span className="font-medium text-slate-900">
                {formatCurrency(totals.subtotal, currency)}
              </span>
            </div>

            {totals.discountAmount > 0 && (
              <div className="flex justify-between text-sm text-emerald-600">
                <span>Discount:</span>
                <span>-{formatCurrency(totals.discountAmount, currency)}</span>
              </div>
            )}

            {totals.taxAmount > 0 && (
              <div className="flex justify-between text-sm text-slate-600">
                <span>Tax ({taxRateInput}%):</span>
                <span>{formatCurrency(totals.taxAmount, currency)}</span>
              </div>
            )}

            <div className="pt-3 border-t border-slate-200 flex justify-between items-baseline">
              <span className="text-base font-bold text-slate-900">Total:</span>
              <span className="text-2xl font-black text-indigo-600 tracking-tight">
                {formatCurrency(totals.total, currency)}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 text-right">
              Authoritative total calculated server-side in minor units.
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="pt-6 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-3">
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleSubmit('draft')}
            className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 font-medium text-sm transition-colors cursor-pointer disabled:opacity-50"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>Save as Draft</span>
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={() => handleSubmit('sent')}
            className="flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-sm shadow-sm transition-colors cursor-pointer disabled:opacity-50"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>Issue & Mark Sent</span>
          </button>
        </div>
      </div>
    </div>
  );
}

