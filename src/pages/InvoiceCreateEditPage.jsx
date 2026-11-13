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
} from 'lucide-react';

export default function InvoiceCreateEditPage() {
  const { id } = useParams();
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
  const [currency, setCurrency] = useState('INR');
  const [discountType, setDiscountType] = useState('none');
  const [discountInput, setDiscountInput] = useState('');
  const [taxRateInput, setTaxRateInput] = useState('0.00');
  const [notes, setNotes] = useState('');
  const [lineItems, setLineItems] = useState([
    { id: '1', description: '', quantity: '1', unitPriceInput: '' },
  ]);

  useEffect(() => {
    if (profile && !id) {
      if (profile.default_currency) setCurrency(profile.default_currency);
      if (profile.default_tax_rate !== undefined) setTaxRateInput(String(profile.default_tax_rate));
    }
  }, [profile, id]);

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
        setCurrency(inv.currency || 'INR');
        setTaxRateInput(String(inv.tax_rate || '0.00'));
        setNotes(inv.notes || '');

        if (inv.discount_type === 'percentage') {
          setDiscountType('percentage');
          setDiscountInput(String((inv.discount_value || 0) / 100));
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
        if (mounted) setErrorMessage(err.message || 'Failed to load invoice draft.');
      } finally {
        if (mounted) setLoadingInvoice(false);
      }
    }

    loadDraft();
    return () => {
      mounted = false;
    };
  }, [id]);

  const handleAddLineItem = () => {
    setLineItems((prev) => [
      ...prev,
      { id: String(Date.now()), description: '', quantity: '1', unitPriceInput: '' },
    ]);
  };

  const handleRemoveLineItem = (index) => {
    if (lineItems.length <= 1) return;
    setLineItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleLineItemChange = (index, field, value) => {
    setLineItems((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  };

  const rawLineItems = lineItems.map((item) => ({
    description: item.description,
    quantity: parseFloat(item.quantity) || 0,
    unit_price: toMinorUnits(parseFloat(item.unitPriceInput) || 0, currency),
  }));

  const parsedTaxRate = parseFloat(taxRateInput) || 0;
  const parsedDiscountValue =
    discountType === 'percentage'
      ? Math.round((parseFloat(discountInput) || 0) * 100)
      : discountType === 'fixed'
      ? toMinorUnits(parseFloat(discountInput) || 0, currency)
      : 0;

  const totals = calculateInvoiceTotals({
    lineItems: rawLineItems,
    taxRate: parsedTaxRate,
    discountType: discountType === 'none' ? null : discountType,
    discountValue: parsedDiscountValue,
    currency,
  });

  const handleSubmit = async (targetStatus) => {
    setErrorMessage('');

    if (!clientId) {
      setErrorMessage('Please select a customer for this invoice.');
      return;
    }

    if (lineItems.length === 0) {
      setErrorMessage('Please add at least one line item.');
      return;
    }

    for (let i = 0; i < lineItems.length; i++) {
      const item = lineItems[i];
      if (!item.description.trim()) {
        setErrorMessage(`Line item ${i + 1} requires a description.`);
        return;
      }
      const qty = parseFloat(item.quantity);
      if (isNaN(qty) || qty <= 0) {
        setErrorMessage(`Line item ${i + 1} has an invalid quantity.`);
        return;
      }
      const price = parseFloat(item.unitPriceInput);
      if (isNaN(price) || price < 0) {
        setErrorMessage(`Line item ${i + 1} has an invalid unit price.`);
        return;
      }
    }

    try {
      setSubmitting(true);
      const invoiceData = {
        id: id || null,
        client_id: clientId,
        issue_date: issueDate,
        due_date: dueDate,
        currency,
        notes: notes.trim() || null,
        discount_type: discountType === 'none' ? null : discountType,
        discount_value: parsedDiscountValue,
        tax_rate: parsedTaxRate,
        line_items: rawLineItems,
      };

      const result = await saveInvoiceAtomic(invoiceData, targetStatus);
      navigate(`/invoices/${result.id}`);
    } catch (err) {
      console.error('Save invoice error:', err);
      setErrorMessage(err.message || 'Failed to save invoice.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingInvoice || clientsLoading || profileLoading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '64px 16px' }}>
        <Loader2 size={28} style={{ color: 'var(--jd-brass)', animation: 'jd-spin 0.7s linear infinite', marginBottom: 10 }} />
        <p style={{ fontSize: '13px', color: 'var(--jd-text-secondary)' }}>Loading invoice details…</p>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '880px', margin: '0 auto' }}>
      {/* Top Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <Link to="/invoices" className="jd-btn jd-btn-ghost jd-btn-sm" style={{ textDecoration: 'none' }}>
          <ArrowLeft size={14} /> Back to Invoices
        </Link>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleSubmit('draft')}
            className="jd-btn jd-btn-secondary jd-btn-sm"
          >
            {submitting ? <Loader2 size={13} className="jd-spinner" /> : <Save size={13} />}
            <span>Save Draft</span>
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleSubmit('sent')}
            className="jd-btn jd-btn-primary jd-btn-sm"
          >
            {submitting ? <Loader2 size={13} className="jd-spinner" /> : <Send size={13} />}
            <span>Issue Invoice</span>
          </button>
        </div>
      </div>

      <div>
        <h1 className="jd-page-heading">
          {id ? 'Edit Draft Invoice' : 'New Generic Invoice'}
        </h1>
        <p style={{ fontSize: '12.5px', color: 'var(--jd-text-muted)', marginTop: 3 }}>
          Create generic service or product invoices with standard line items and currencies.
        </p>
      </div>

      {errorMessage && (
        <div className="jd-alert jd-alert-error">
          <AlertCircle size={15} style={{ flexShrink: 0 }} />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Main Invoice Form Card */}
      <div className="jd-card" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 140px 140px', gap: '14px' }}>
          <div>
            <label className="jd-label">Customer <span style={{ color: 'var(--jd-danger)' }}>*</span></label>
            <select
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="jd-input jd-select"
            >
              <option value="">— Select Customer —</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="jd-label">Issue Date</label>
            <input
              type="date"
              value={issueDate}
              onChange={(e) => setIssueDate(e.target.value)}
              className="jd-input jd-tabular"
            />
          </div>
          <div>
            <label className="jd-label">Due Date</label>
            <input
              type="date"
              value={dueDate}
              min={issueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="jd-input jd-tabular"
            />
          </div>
        </div>

        {/* Line Items */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
            <span className="jd-section-heading" style={{ marginBottom: 0, paddingBottom: 0, borderBottom: 'none' }}>
              Line Items
            </span>
            <button
              type="button"
              onClick={handleAddLineItem}
              className="jd-btn jd-btn-secondary jd-btn-sm"
            >
              <Plus size={13} /> Add Item
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {lineItems.map((item, index) => {
              const lineAmount = totals.lineTotals[index] || 0;
              return (
                <div
                  key={item.id}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 100px 120px 120px 32px',
                    gap: '10px',
                    alignItems: 'center',
                    background: 'var(--jd-surface-secondary)',
                    padding: '8px 12px',
                    borderRadius: 'var(--jd-radius-md)',
                  }}
                >
                  <input
                    type="text"
                    placeholder="Description"
                    value={item.description}
                    onChange={(e) => handleLineItemChange(index, 'description', e.target.value)}
                    className="jd-input"
                  />
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    placeholder="Qty"
                    value={item.quantity}
                    onChange={(e) => handleLineItemChange(index, 'quantity', e.target.value)}
                    className="jd-input jd-tabular"
                    style={{ textAlign: 'right' }}
                  />
                  <input
                    type="number"
                    step="any"
                    min="0"
                    placeholder="Price"
                    value={item.unitPriceInput}
                    onChange={(e) => handleLineItemChange(index, 'unitPriceInput', e.target.value)}
                    className="jd-input jd-tabular"
                    style={{ textAlign: 'right' }}
                  />
                  <div className="jd-tabular" style={{ textAlign: 'right', fontWeight: 600, fontSize: '13px' }}>
                    {formatCurrency(lineAmount, currency)}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveLineItem(index)}
                    disabled={lineItems.length === 1}
                    className="jd-btn jd-btn-ghost jd-btn-icon jd-btn-sm"
                    style={{ color: 'var(--jd-danger)', opacity: lineItems.length === 1 ? 0.3 : 1 }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Notes & Summary */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: '24px', alignItems: 'start', paddingTop: 16, borderTop: '1px solid var(--jd-border)' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label className="jd-label">Notes &amp; Payment Terms</label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Payment due via bank transfer. Thank you for your business."
                className="jd-input"
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div>
                <label className="jd-label">Discount</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <select
                    value={discountType}
                    onChange={(e) => {
                      setDiscountType(e.target.value);
                      if (e.target.value === 'none') setDiscountInput('');
                    }}
                    className="jd-input jd-select jd-input-sm"
                    style={{ width: '100px' }}
                  >
                    <option value="none">None</option>
                    <option value="percentage">%</option>
                    <option value="fixed">Fixed</option>
                  </select>
                  {discountType !== 'none' && (
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={discountInput}
                      onChange={(e) => setDiscountInput(e.target.value)}
                      placeholder={discountType === 'percentage' ? '10' : '50'}
                      className="jd-input jd-tabular jd-input-sm"
                    />
                  )}
                </div>
              </div>

              <div>
                <label className="jd-label">Tax Rate (%)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  value={taxRateInput}
                  onChange={(e) => setTaxRateInput(e.target.value)}
                  className="jd-input jd-tabular jd-input-sm"
                />
              </div>
            </div>
          </div>

          {/* Summary */}
          <div style={{ background: 'var(--jd-surface-secondary)', borderRadius: 'var(--jd-radius-md)', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', color: 'var(--jd-text-secondary)' }}>
              <span>Subtotal</span>
              <span className="jd-tabular" style={{ fontWeight: 600, color: 'var(--jd-text)' }}>{formatCurrency(totals.subtotal, currency)}</span>
            </div>
            {totals.discountAmount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', color: 'var(--jd-danger)' }}>
                <span>Discount</span>
                <span className="jd-tabular" style={{ fontWeight: 600 }}>−{formatCurrency(totals.discountAmount, currency)}</span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', color: 'var(--jd-text-secondary)' }}>
              <span>Tax ({parsedTaxRate}%)</span>
              <span className="jd-tabular">{formatCurrency(totals.taxAmount, currency)}</span>
            </div>
            <div className="jd-divider" style={{ margin: '4px 0' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--jd-text)' }}>Total</span>
              <span className="jd-tabular" style={{ fontSize: '20px', fontWeight: 800, color: 'var(--jd-forest)' }}>
                {formatCurrency(totals.total, currency)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
