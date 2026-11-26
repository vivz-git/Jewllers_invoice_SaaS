import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useJewelleryInvoices } from '../hooks/useJewelleryInvoices.js';
import JewelleryInvoicePdfDocument from '../components/invoices/JewelleryInvoicePdfDocument.jsx';
import { pdf } from '@react-pdf/renderer';
import { formatPaiseToRupees, formatGrams } from '../lib/jewelleryCalculations.js';
import {
  ArrowLeft,
  Download,
  Printer,
  Edit2,
  CheckCircle,
  CreditCard,
  Trash2,
  AlertCircle,
  Loader2,
  Send,
  X,
  Plus,
} from 'lucide-react';

export default function JewelleryInvoiceViewPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const {
    getJewelleryInvoiceById,
    issueInvoice,
    recordPayment,
    deleteDraft,
  } = useJewelleryInvoices();

  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMessage, setActionMessage] = useState({ type: '', text: '' });
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [issuing, setIssuing] = useState(false);

  // Payment modal state
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0]);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [paymentAmountRupees, setPaymentAmountRupees] = useState('');
  const [paymentRef, setPaymentRef] = useState('');
  const [paymentNotes, setPaymentNotes] = useState('');
  const [recordingPayment, setRecordingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState('');

  const loadInvoice = async () => {
    try {
      setLoading(true);
      setError('');
      const data = await getJewelleryInvoiceById(id);
      setInvoice(data);
    } catch (err) {
      setError(err.message || 'Failed to load jewellery invoice.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInvoice();
  }, [id]);

  const handleDownloadPdf = async () => {
    if (!invoice) return;
    try {
      setDownloadingPdf(true);
      const blob = await pdf(<JewelleryInvoicePdfDocument invoice={invoice} />).toBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${invoice.invoice_number || 'jewellery_bill'}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('PDF error:', err);
      alert('Failed to generate PDF. Please try again.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleIssueInvoice = async () => {
    const confirmed = window.confirm(
      'Issue and finalize this jewellery invoice? This will allocate an official statutory serial number and lock the line items against further edits.'
    );
    if (!confirmed) return;

    try {
      setIssuing(true);
      const res = await issueInvoice(invoice.id);
      setActionMessage({
        type: 'success',
        text: `Invoice issued successfully with official serial number ${res.invoice_number}!`,
      });
      await loadInvoice();
    } catch (err) {
      setActionMessage({ type: 'error', text: err.message || 'Failed to issue invoice.' });
    } finally {
      setIssuing(false);
    }
  };

  const handleDeleteDraft = async () => {
    const confirmed = window.confirm(
      `Delete draft "${invoice.invoice_number}"? This action cannot be undone.`
    );
    if (!confirmed) return;

    try {
      await deleteDraft(invoice.id);
      navigate('/invoices');
    } catch (err) {
      alert(err.message || 'Failed to delete draft invoice.');
    }
  };

  const openPaymentModal = () => {
    const balancePaise = Math.max(0, (invoice.final_total_paise || 0) - (invoice.amount_paid_paise || 0));
    setPaymentAmountRupees((balancePaise / 100).toFixed(2));
    setPaymentDate(new Date().toISOString().split('T')[0]);
    setPaymentMethod('cash');
    setPaymentRef('');
    setPaymentNotes('');
    setPaymentError('');
    setPaymentModalOpen(true);
  };

  const handleRecordPaymentSubmit = async (e) => {
    e.preventDefault();
    setPaymentError('');

    const rupees = parseFloat(paymentAmountRupees);
    if (!rupees || rupees <= 0) {
      setPaymentError('Please enter a valid positive payment amount.');
      return;
    }

    const amountPaise = Math.round(rupees * 100);
    const balancePaise = Math.max(0, (invoice.final_total_paise || 0) - (invoice.amount_paid_paise || 0));

    if (amountPaise > balancePaise) {
      setPaymentError(`Payment cannot exceed outstanding balance of ${formatPaiseToRupees(balancePaise)}.`);
      return;
    }

    try {
      setRecordingPayment(true);
      await recordPayment({
        invoiceId: invoice.id,
        paymentDate,
        amountPaise,
        paymentMethod,
        referenceNumber: paymentRef,
        notes: paymentNotes,
      });

      setPaymentModalOpen(false);
      setActionMessage({
        type: 'success',
        text: `Payment of ${formatPaiseToRupees(amountPaise)} recorded successfully!`,
      });
      await loadInvoice();
    } catch (err) {
      setPaymentError(err.message || 'Failed to record payment.');
    } finally {
      setRecordingPayment(false);
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '64px 16px' }}>
        <Loader2 size={28} style={{ color: 'var(--jd-brass)', animation: 'jd-spin 0.7s linear infinite', marginBottom: 10 }} />
        <p style={{ fontSize: '13px', color: 'var(--jd-text-secondary)' }}>Loading jewellery bill…</p>
      </div>
    );
  }

  if (error || !invoice) {
    return (
      <div className="jd-card" style={{ maxWidth: '480px', margin: '40px auto', padding: '32px', textAlign: 'center' }}>
        <AlertCircle size={32} style={{ color: 'var(--jd-danger)', margin: '0 auto 12px' }} />
        <h2 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--jd-text)' }}>Bill Not Found</h2>
        <p style={{ fontSize: '13px', color: 'var(--jd-text-muted)', marginTop: 6 }}>{error || 'The requested jewellery invoice could not be found.'}</p>
        <Link to="/invoices" className="jd-btn jd-btn-secondary" style={{ marginTop: 16 }}>
          <ArrowLeft size={13} /> Back to Invoices
        </Link>
      </div>
    );
  }

  const seller = invoice.seller_snapshot || {};
  const client = invoice.client_snapshot || invoice.client || {};
  const items = invoice.items || [];
  const payments = invoice.payments || [];
  const isDraft = invoice.status === 'draft';
  const amountPaidPaise = invoice.amount_paid_paise || 0;
  const balancePaise = Math.max(0, (invoice.final_total_paise || 0) - amountPaidPaise);

  return (
    <div className="invoice-view-container" style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '960px', margin: '0 auto' }}>

      {/* Top Bar: Back & Actions */}
      <div className="no-print" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <Link
          to="/invoices"
          className="jd-btn jd-btn-ghost jd-btn-sm"
          style={{ textDecoration: 'none' }}
        >
          <ArrowLeft size={14} /> Back to Invoices
        </Link>

        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          {isDraft && (
            <>
              <Link to={`/billing?draftId=${invoice.id}`} className="jd-btn jd-btn-secondary jd-btn-sm">
                <Edit2 size={13} /> Edit Draft
              </Link>
              <button onClick={handleDeleteDraft} className="jd-btn jd-btn-ghost jd-btn-sm" style={{ color: 'var(--jd-danger)' }}>
                <Trash2 size={13} /> Delete
              </button>
              <button
                onClick={handleIssueInvoice}
                disabled={issuing}
                className="jd-btn jd-btn-primary jd-btn-sm"
              >
                {issuing ? <Loader2 size={13} className="jd-spinner" /> : <Send size={13} />}
                <span>Issue Final Bill</span>
              </button>
            </>
          )}

          {!isDraft && balancePaise > 0 && (
            <button onClick={openPaymentModal} className="jd-btn jd-btn-primary jd-btn-sm">
              <CreditCard size={13} /> Record Payment
            </button>
          )}

          <button onClick={handlePrint} className="jd-btn jd-btn-secondary jd-btn-sm">
            <Printer size={13} /> Print
          </button>

          <button
            onClick={handleDownloadPdf}
            disabled={downloadingPdf}
            className="jd-btn jd-btn-secondary jd-btn-sm"
          >
            {downloadingPdf ? <Loader2 size={13} className="jd-spinner" /> : <Download size={13} />}
            <span>PDF</span>
          </button>
        </div>
      </div>

      {/* Notifications */}
      {actionMessage.text && (
        <div className={`no-print jd-alert jd-alert-${actionMessage.type === 'success' ? 'success' : 'error'}`} style={{ justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {actionMessage.type === 'success' ? <CheckCircle size={15} /> : <AlertCircle size={15} />}
            <span>{actionMessage.text}</span>
          </div>
          <button type="button" onClick={() => setActionMessage({ type: '', text: '' })} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* Printable Invoice Sheet */}
      <div
        className="jd-card invoice-sheet-card"
        style={{
          background: 'var(--jd-surface)',
          padding: '36px 40px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
        }}
      >
        {/* Invoice Sheet Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 20, paddingBottom: 24, borderBottom: '1px solid var(--jd-border)' }}>
          <div>
            <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--jd-brass)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 4 }}>
              {isDraft ? 'Provisional Draft' : 'Official Jewellery Tax Invoice'}
            </div>
            <h1 className="jd-serif" style={{ fontSize: '28px', fontWeight: 600, color: 'var(--jd-text)', lineHeight: 1.15 }}>
              {seller.business_name || 'Jewellery Shop'}
            </h1>
            <div style={{ fontSize: '12px', color: 'var(--jd-text-secondary)', marginTop: 6, lineHeight: 1.5 }}>
              {seller.address_line1 && <div>{seller.address_line1}</div>}
              {(seller.city || seller.state) && (
                <div>{[seller.city, seller.state, seller.postal_code].filter(Boolean).join(', ')}{seller.state_code ? ` (State: ${seller.state_code})` : ''}</div>
              )}
              {seller.contact_phone && <div>📞 {seller.contact_phone}</div>}
              {seller.gstin && <div className="jd-tabular" style={{ fontWeight: 600, color: 'var(--jd-forest)', marginTop: 2 }}>GSTIN: {seller.gstin}</div>}
            </div>
          </div>

          <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
            <div>
              {isDraft ? (
                <span className="jd-badge jd-badge-draft">DRAFT</span>
              ) : invoice.payment_status === 'paid' ? (
                <span className="jd-badge jd-badge-paid">PAID</span>
              ) : invoice.payment_status === 'partially_paid' ? (
                <span className="jd-badge jd-badge-partial">PARTIALLY PAID</span>
              ) : (
                <span className="jd-badge jd-badge-issued">ISSUED / UNPAID</span>
              )}
            </div>
            <div className="jd-tabular" style={{ fontSize: '16px', fontWeight: 700, color: 'var(--jd-text)', marginTop: 4 }}>
              {invoice.invoice_number}
            </div>
            <div className="jd-tabular" style={{ fontSize: '12px', color: 'var(--jd-text-secondary)' }}>
              Date: <strong style={{ color: 'var(--jd-text)' }}>{invoice.issue_date}</strong>
            </div>
            <div style={{ fontSize: '11.5px', color: 'var(--jd-text-muted)' }}>
              {invoice.is_inter_state ? 'Inter-State (IGST 3%)' : 'Intra-State (CGST 1.5% + SGST 1.5%)'}
            </div>
          </div>
        </div>

        {/* Customer Details Box */}
        <div style={{
          marginTop: 20,
          marginBottom: 24,
          padding: '14px 18px',
          background: 'var(--jd-surface-secondary)',
          borderRadius: 'var(--jd-radius-md)',
          display: 'flex',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 16,
        }}>
          <div>
            <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--jd-brass)', letterSpacing: '0.06em', marginBottom: 2 }}>
              Customer Details
            </div>
            <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--jd-text)' }}>
              {client.name || 'Walk-in Customer'}
            </div>
            {client.phone && <div className="jd-tabular" style={{ fontSize: '12px', color: 'var(--jd-text-secondary)' }}>📞 {client.phone}</div>}
            {client.email && <div style={{ fontSize: '12px', color: 'var(--jd-text-secondary)' }}>✉ {client.email}</div>}
          </div>

          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--jd-brass)', letterSpacing: '0.06em', marginBottom: 2 }}>
              Place of Supply
            </div>
            {client.address_line1 && <div style={{ fontSize: '12px', color: 'var(--jd-text-secondary)' }}>{client.address_line1}</div>}
            {(client.city || client.state) && (
              <div style={{ fontSize: '12px', color: 'var(--jd-text-secondary)' }}>
                {[client.city, client.state, client.postal_code].filter(Boolean).join(', ')}
              </div>
            )}
            {client.gstin && (
              <div className="jd-tabular" style={{ fontSize: '12px', fontWeight: 600, color: 'var(--jd-forest)', marginTop: 2 }}>
                GSTIN: {client.gstin}
              </div>
            )}
          </div>
        </div>

        {/* Line Items Table */}
        <div className="invoice-table-wrap" style={{ overflowX: 'auto', marginBottom: 24 }}>
          <table className="jd-table">
            <thead>
              <tr>
                <th style={{ width: 30 }}>#</th>
                <th>Description</th>
                <th>Purity</th>
                <th>HSN</th>
                <th style={{ textAlign: 'right' }}>Gross Wt</th>
                <th style={{ textAlign: 'right' }}>Stone Wt</th>
                <th style={{ textAlign: 'right' }}>Net Wt</th>
                <th style={{ textAlign: 'right' }}>Rate (₹/g)</th>
                <th style={{ textAlign: 'right' }}>Making</th>
                <th style={{ textAlign: 'right' }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {items.map((it, idx) => (
                <tr key={it.id || idx}>
                  <td className="jd-tabular" style={{ color: 'var(--jd-text-muted)' }}>{idx + 1}</td>
                  <td style={{ fontWeight: 600 }}>{it.description || `Gold Jewellery (${it.purity || '22K'})`}</td>
                  <td><span className="jd-badge jd-badge-draft">{it.purity}</span></td>
                  <td className="jd-tabular" style={{ fontSize: '12px', color: 'var(--jd-text-secondary)' }}>{it.hsn_code || '7113'}</td>
                  <td className="jd-tabular" style={{ textAlign: 'right' }}>{formatGrams(it.gross_weight_mg)} g</td>
                  <td className="jd-tabular" style={{ textAlign: 'right', color: 'var(--jd-text-muted)' }}>{formatGrams(it.stone_weight_mg || 0)} g</td>
                  <td className="jd-tabular" style={{ textAlign: 'right', fontWeight: 600, color: 'var(--jd-forest)' }}>{formatGrams(it.net_weight_mg)} g</td>
                  <td className="jd-tabular" style={{ textAlign: 'right' }}>₹{((it.gold_rate_paise_per_gram || 0) / 100).toFixed(0)}</td>
                  <td className="jd-tabular" style={{ textAlign: 'right' }}>{formatPaiseToRupees(it.making_charge_paise)}</td>
                  <td className="jd-tabular" style={{ textAlign: 'right', fontWeight: 700 }}>{formatPaiseToRupees(it.item_total_paise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Calculation & Terms Breakdown */}
        <div
          className="invoice-totals-grid"
          style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: '30px', alignItems: 'start', paddingTop: 16, borderTop: '1px solid var(--jd-border)' }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {invoice.notes && (
              <div style={{ padding: '12px 14px', background: 'var(--jd-surface-secondary)', borderRadius: 'var(--jd-radius-md)', fontSize: '12px' }}>
                <span style={{ fontWeight: 600, color: 'var(--jd-text)', display: 'block', marginBottom: 2 }}>Notes:</span>
                <span style={{ color: 'var(--jd-text-secondary)' }}>{invoice.notes}</span>
              </div>
            )}

            <div style={{ fontSize: '11px', color: 'var(--jd-text-muted)', lineHeight: 1.6 }}>
              <div style={{ fontWeight: 600, color: 'var(--jd-text-secondary)', marginBottom: 2 }}>Declarations &amp; Terms:</div>
              <div>• Gold purity certified as declared. Tested as per applicable Indian hallmark standards.</div>
              <div>• Goods once sold are subject to terms and condition of exchange within policy window.</div>
              <div>• Disputes subject to local shop jurisdiction.</div>
            </div>
          </div>

          {/* Totals Table */}
          <div style={{ background: 'var(--jd-surface-secondary)', borderRadius: 'var(--jd-radius-md)', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', color: 'var(--jd-text-secondary)' }}>
              <span>Subtotal</span>
              <span className="jd-tabular" style={{ fontWeight: 600, color: 'var(--jd-text)' }}>{formatPaiseToRupees(invoice.subtotal_paise)}</span>
            </div>

            {invoice.discount_paise > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', color: 'var(--jd-danger)' }}>
                <span>Discount</span>
                <span className="jd-tabular" style={{ fontWeight: 600 }}>−{formatPaiseToRupees(invoice.discount_paise)}</span>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', color: 'var(--jd-text-secondary)' }}>
              <span>Taxable Value</span>
              <span className="jd-tabular" style={{ fontWeight: 600, color: 'var(--jd-text)' }}>{formatPaiseToRupees(invoice.taxable_amount_paise)}</span>
            </div>

            <div className="jd-divider" style={{ margin: '4px 0' }} />

            {invoice.is_inter_state ? (
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--jd-text-secondary)' }}>
                <span>IGST @ {invoice.igst_rate_percent || 3}%</span>
                <span className="jd-tabular">{formatPaiseToRupees(invoice.igst_paise)}</span>
              </div>
            ) : (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--jd-text-secondary)' }}>
                  <span>CGST @ {invoice.cgst_rate_percent || 1.5}%</span>
                  <span className="jd-tabular">{formatPaiseToRupees(invoice.cgst_paise)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--jd-text-secondary)' }}>
                  <span>SGST @ {invoice.sgst_rate_percent || 1.5}%</span>
                  <span className="jd-tabular">{formatPaiseToRupees(invoice.sgst_paise)}</span>
                </div>
              </>
            )}

            {invoice.enable_round_off && invoice.round_off_paise !== 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--jd-text-muted)' }}>
                <span>Round-off</span>
                <span className="jd-tabular">{invoice.round_off_paise > 0 ? '+' : ''}{formatPaiseToRupees(invoice.round_off_paise)}</span>
              </div>
            )}

            <div className="jd-divider" style={{ margin: '6px 0' }} />

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--jd-text)' }}>Grand Total</span>
              <span className="jd-tabular" style={{ fontSize: '20px', fontWeight: 800, color: 'var(--jd-forest)' }}>
                {formatPaiseToRupees(invoice.final_total_paise)}
              </span>
            </div>

            {!isDraft && (
              <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--jd-border)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', color: 'var(--jd-success)' }}>
                  <span>Paid Amount</span>
                  <span className="jd-tabular" style={{ fontWeight: 600 }}>{formatPaiseToRupees(amountPaidPaise)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', fontWeight: 700, color: balancePaise > 0 ? 'var(--jd-danger)' : 'var(--jd-text-muted)' }}>
                  <span>Balance Due</span>
                  <span className="jd-tabular">{formatPaiseToRupees(balancePaise)}</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Signatures */}
        <div className="invoice-signatures" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 24, marginTop: 48, paddingTop: 16 }}>
          <div style={{ width: 180, borderTop: '1px solid var(--jd-border-strong)', textAlign: 'center', fontSize: '11px', color: 'var(--jd-text-muted)', paddingTop: 6 }}>
            Customer Signature
          </div>
          <div style={{ width: 220, borderTop: '1px solid var(--jd-border-strong)', textAlign: 'center', fontSize: '11px', color: 'var(--jd-text-muted)', paddingTop: 6 }}>
            <div style={{ fontWeight: 600, color: 'var(--jd-text)' }}>{seller.authorized_signatory || seller.business_name || 'Authorised Signatory'}</div>
            <div>Authorised Signatory</div>
          </div>
        </div>
      </div>

      {/* Payment History Section (Issued Bills) */}
      {!isDraft && (
        <div className="jd-card no-print" style={{ padding: '20px 24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <CreditCard size={15} style={{ color: 'var(--jd-brass)' }} />
              <span className="jd-section-heading" style={{ marginBottom: 0, paddingBottom: 0, borderBottom: 'none' }}>
                Payment History
              </span>
            </div>
            {balancePaise > 0 && (
              <button onClick={openPaymentModal} className="jd-btn jd-btn-primary jd-btn-sm">
                <Plus size={13} /> Add Payment
              </button>
            )}
          </div>

          {payments.length === 0 ? (
            <div style={{ padding: '24px', textAlign: 'center', color: 'var(--jd-text-muted)', fontSize: '12.5px' }}>
              No payments recorded yet for this invoice.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="jd-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Method</th>
                    <th>Reference / UTR</th>
                    <th>Notes</th>
                    <th style={{ textAlign: 'right' }}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="jd-tabular">{p.payment_date}</td>
                      <td style={{ fontWeight: 600, textTransform: 'capitalize' }}>
                        {p.payment_method?.replace('_', ' ')}
                      </td>
                      <td className="jd-tabular" style={{ color: 'var(--jd-text-secondary)' }}>{p.reference_number || '—'}</td>
                      <td style={{ color: 'var(--jd-text-secondary)' }}>{p.notes || '—'}</td>
                      <td className="jd-tabular" style={{ textAlign: 'right', fontWeight: 700, color: 'var(--jd-success)' }}>
                        {formatPaiseToRupees(p.amount_paise)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Record Payment Modal */}
      {paymentModalOpen && (
        <div className="jd-modal-backdrop">
          <div className="jd-modal" style={{ padding: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CreditCard size={16} style={{ color: 'var(--jd-forest)' }} />
                <span style={{ fontSize: '15px', fontWeight: 700, color: 'var(--jd-text)' }}>Record Customer Payment</span>
              </div>
              <button
                type="button"
                onClick={() => setPaymentModalOpen(false)}
                className="jd-btn jd-btn-ghost jd-btn-icon jd-btn-sm"
              >
                <X size={16} />
              </button>
            </div>

            {paymentError && (
              <div className="jd-alert jd-alert-error" style={{ marginBottom: 14 }}>
                <AlertCircle size={14} />
                <span>{paymentError}</span>
              </div>
            )}

            <form onSubmit={handleRecordPaymentSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label className="jd-label">Payment Date <span style={{ color: 'var(--jd-danger)' }}>*</span></label>
                <input
                  type="date"
                  required
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="jd-input jd-tabular"
                />
              </div>

              <div>
                <label className="jd-label">Payment Method <span style={{ color: 'var(--jd-danger)' }}>*</span></label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="jd-input jd-select"
                >
                  <option value="cash">Cash</option>
                  <option value="upi">UPI (GPay / PhonePe / Paytm)</option>
                  <option value="card">Card (Debit / Credit)</option>
                  <option value="bank_transfer">Bank Transfer (NEFT / RTGS / IMPS)</option>
                  <option value="cheque">Cheque</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label className="jd-label">Amount Received (₹) <span style={{ color: 'var(--jd-danger)' }}>*</span></label>
                  <span className="jd-tabular" style={{ fontSize: '11px', color: 'var(--jd-text-muted)' }}>
                    Balance: {formatPaiseToRupees(balancePaise)}
                  </span>
                </div>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={(balancePaise / 100).toFixed(2)}
                  required
                  value={paymentAmountRupees}
                  onChange={(e) => setPaymentAmountRupees(e.target.value)}
                  placeholder="0.00"
                  className="jd-input jd-tabular"
                />
              </div>

              <div>
                <label className="jd-label">Reference / UTR / Cheque #</label>
                <input
                  type="text"
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  placeholder="e.g. UPI Ref 324598124012"
                  className="jd-input"
                />
              </div>

              <div>
                <label className="jd-label">Notes</label>
                <input
                  type="text"
                  value={paymentNotes}
                  onChange={(e) => setPaymentNotes(e.target.value)}
                  placeholder="e.g. Received at counter"
                  className="jd-input"
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                <button
                  type="button"
                  onClick={() => setPaymentModalOpen(false)}
                  className="jd-btn jd-btn-secondary jd-btn-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={recordingPayment}
                  className="jd-btn jd-btn-primary jd-btn-sm"
                >
                  {recordingPayment && <Loader2 size={13} className="jd-spinner" />}
                  <span>Save Payment</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
