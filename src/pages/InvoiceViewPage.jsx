import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useInvoices } from '../hooks/useInvoices.js';
import StatusBadge from '../components/invoices/StatusBadge.jsx';
import InvoicePdfDocument from '../components/invoices/InvoicePdfDocument.jsx';
import { pdf } from '@react-pdf/renderer';
import { formatCurrency } from '../lib/calculations.js';
import { formatDateDisplay, getLocalTodayString } from '../lib/dates.js';
import {
  ArrowLeft,
  Download,
  CheckCircle,
  Edit2,
  Lock,
  Loader2,
  AlertCircle,
  Building2,
  User,
  X,
} from 'lucide-react';

export default function InvoiceViewPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { getInvoiceById, markInvoicePaid } = useInvoices();

  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  // Mark as paid modal
  const [paidModalOpen, setPaidModalOpen] = useState(false);
  const [paymentDate, setPaymentDate] = useState(getLocalTodayString());
  const [markingPaid, setMarkingPaid] = useState(false);

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        setLoading(true);
        setError('');
        const data = await getInvoiceById(id);
        if (mounted) setInvoice(data);
      } catch (err) {
        if (mounted) setError(err.message || 'Failed to load invoice.');
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, [id]);

  const handleDownloadPdf = async () => {
    if (!invoice) return;

    try {
      setDownloadingPdf(true);
      const blob = await pdf(<InvoicePdfDocument invoice={invoice} />).toBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${invoice.invoice_number || 'invoice'}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('PDF generation error:', err);
      alert('Failed to generate PDF. Please try again.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleConfirmPaid = async () => {
    try {
      setMarkingPaid(true);
      await markInvoicePaid(invoice.id, paymentDate);
      setInvoice((prev) => ({
        ...prev,
        status: 'paid',
        payment_date: paymentDate,
        is_overdue: false,
      }));
      setPaidModalOpen(false);
    } catch (err) {
      alert(err.message || 'Failed to mark invoice as paid.');
    } finally {
      setMarkingPaid(false);
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '64px 16px' }}>
        <Loader2 size={28} style={{ color: 'var(--jd-brass)', animation: 'jd-spin 0.7s linear infinite', marginBottom: 10 }} />
        <p style={{ fontSize: '13px', color: 'var(--jd-text-secondary)' }}>Loading invoice details…</p>
      </div>
    );
  }

  if (error || !invoice) {
    return (
      <div className="jd-card" style={{ maxWidth: '480px', margin: '40px auto', padding: '32px', textAlign: 'center' }}>
        <AlertCircle size={32} style={{ color: 'var(--jd-danger)', margin: '0 auto 12px' }} />
        <h2 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--jd-text)' }}>Invoice Not Found</h2>
        <p style={{ fontSize: '13px', color: 'var(--jd-text-muted)', marginTop: 6 }}>{error || 'This invoice does not exist or you do not have permission to view it.'}</p>
        <Link to="/invoices" className="jd-btn jd-btn-secondary" style={{ marginTop: 16 }}>
          <ArrowLeft size={13} /> Back to Invoices
        </Link>
      </div>
    );
  }

  const seller = invoice.seller_snapshot || {};
  const client = invoice.client_snapshot || {};
  const currency = invoice.currency || 'INR';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '880px', margin: '0 auto' }}>
      {/* Top Action Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <Link
          to="/invoices"
          className="jd-btn jd-btn-ghost jd-btn-sm"
          style={{ textDecoration: 'none' }}
        >
          <ArrowLeft size={14} /> Back to Invoices
        </Link>

        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          {invoice.status === 'draft' && (
            <Link
              to={`/invoices/${invoice.id}/edit`}
              className="jd-btn jd-btn-secondary jd-btn-sm"
            >
              <Edit2 size={13} /> Edit Draft
            </Link>
          )}

          {invoice.status === 'sent' && (
            <button
              onClick={() => setPaidModalOpen(true)}
              className="jd-btn jd-btn-primary jd-btn-sm"
            >
              <CheckCircle size={13} /> Mark as Paid
            </button>
          )}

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

      {/* Immutability Banner */}
      {invoice.status !== 'draft' && (
        <div className="jd-alert jd-alert-info">
          <Lock size={14} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>
            This invoice is <strong>{invoice.status.toUpperCase()}</strong> and locked. Business and client details shown below reflect the frozen snapshot.
          </span>
        </div>
      )}

      {/* Styled Printable / Read-only Invoice Card */}
      <div className="jd-card" style={{ padding: '36px 40px', background: 'var(--jd-surface)' }}>
        {/* Header Block */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 20, paddingBottom: 24, borderBottom: '1px solid var(--jd-border)' }}>
          <div>
            <h1 className="jd-serif" style={{ fontSize: '26px', fontWeight: 600, color: 'var(--jd-text)', lineHeight: 1.2 }}>
              {seller.business_name || 'Business Name'}
            </h1>
            <div style={{ fontSize: '12px', color: 'var(--jd-text-secondary)', marginTop: 6, lineHeight: 1.5 }}>
              {seller.contact_email && <div>{seller.contact_email}</div>}
              {seller.contact_phone && <div>{seller.contact_phone}</div>}
              {seller.address_line1 && <div>{seller.address_line1}</div>}
              {seller.city && (
                <div>{[seller.city, seller.state, seller.postal_code, seller.country].filter(Boolean).join(', ')}</div>
              )}
            </div>
          </div>

          <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
            <div className="jd-serif" style={{ fontSize: '24px', fontWeight: 700, color: 'var(--jd-forest)', letterSpacing: '0.04em' }}>
              INVOICE
            </div>
            <div className="jd-tabular" style={{ fontSize: '15px', fontWeight: 700, color: 'var(--jd-text)' }}>
              #{invoice.invoice_number}
            </div>
            <div className="jd-tabular" style={{ fontSize: '12px', color: 'var(--jd-text-secondary)' }}>
              Issue: {formatDateDisplay(invoice.issue_date)}
            </div>
            <div className="jd-tabular" style={{ fontSize: '12px', color: 'var(--jd-text-secondary)' }}>
              Due: {formatDateDisplay(invoice.due_date)}
            </div>
            <div style={{ marginTop: 4 }}>
              <StatusBadge status={invoice.status} isOverdue={invoice.is_overdue} />
            </div>
          </div>
        </div>

        {/* Parties Block */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', padding: '20px 0', borderBottom: '1px solid var(--jd-border)' }}>
          <div style={{ background: 'var(--jd-surface-secondary)', borderRadius: 'var(--jd-radius-md)', padding: '14px 18px' }}>
            <span className="jd-section-heading" style={{ marginBottom: 6, paddingBottom: 0, borderBottom: 'none' }}>
              From (Seller)
            </span>
            <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--jd-text)' }}>{seller.business_name}</div>
            <div style={{ fontSize: '12px', color: 'var(--jd-text-secondary)', marginTop: 2 }}>{seller.contact_email}</div>
            <div className="jd-tabular" style={{ fontSize: '12px', color: 'var(--jd-text-secondary)' }}>{seller.contact_phone}</div>
          </div>

          <div style={{ background: 'var(--jd-surface-secondary)', borderRadius: 'var(--jd-radius-md)', padding: '14px 18px' }}>
            <span className="jd-section-heading" style={{ marginBottom: 6, paddingBottom: 0, borderBottom: 'none' }}>
              Billed To (Client)
            </span>
            <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--jd-text)' }}>{client.name}</div>
            <div style={{ fontSize: '12px', color: 'var(--jd-text-secondary)', marginTop: 2 }}>{client.email}</div>
            <div className="jd-tabular" style={{ fontSize: '12px', color: 'var(--jd-text-secondary)' }}>{client.phone}</div>
            {client.address_line1 && (
              <div style={{ fontSize: '12px', color: 'var(--jd-text-secondary)', marginTop: 2 }}>
                {[client.address_line1, client.city, client.state, client.country].filter(Boolean).join(', ')}
              </div>
            )}
          </div>
        </div>

        {/* Line Items Table */}
        <div style={{ overflowX: 'auto', margin: '24px 0' }}>
          <table className="jd-table">
            <thead>
              <tr>
                <th>Description</th>
                <th style={{ textAlign: 'right' }}>Qty</th>
                <th style={{ textAlign: 'right' }}>Unit Price</th>
                <th style={{ textAlign: 'right' }}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {(invoice.items || []).map((item, index) => (
                <tr key={item.id || index}>
                  <td style={{ fontWeight: 500 }}>{item.description}</td>
                  <td className="jd-tabular" style={{ textAlign: 'right' }}>{item.quantity}</td>
                  <td className="jd-tabular" style={{ textAlign: 'right' }}>{formatCurrency(item.unit_price, currency)}</td>
                  <td className="jd-tabular" style={{ textAlign: 'right', fontWeight: 600 }}>{formatCurrency(item.amount, currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals Block */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: '30px', alignItems: 'start' }}>
          <div>
            {invoice.notes && (
              <div style={{ padding: '12px 14px', background: 'var(--jd-surface-secondary)', borderRadius: 'var(--jd-radius-md)', fontSize: '12px' }}>
                <span style={{ fontWeight: 600, color: 'var(--jd-text)', display: 'block', marginBottom: 2 }}>Notes:</span>
                <span style={{ color: 'var(--jd-text-secondary)' }}>{invoice.notes}</span>
              </div>
            )}
          </div>

          <div style={{ background: 'var(--jd-surface-secondary)', borderRadius: 'var(--jd-radius-md)', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', color: 'var(--jd-text-secondary)' }}>
              <span>Subtotal</span>
              <span className="jd-tabular" style={{ fontWeight: 600, color: 'var(--jd-text)' }}>{formatCurrency(invoice.subtotal, currency)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', color: 'var(--jd-text-secondary)' }}>
              <span>Tax ({invoice.tax_rate}%)</span>
              <span className="jd-tabular">{formatCurrency(invoice.tax_amount, currency)}</span>
            </div>
            <div className="jd-divider" style={{ margin: '4px 0' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--jd-text)' }}>Total</span>
              <span className="jd-tabular" style={{ fontSize: '20px', fontWeight: 800, color: 'var(--jd-forest)' }}>
                {formatCurrency(invoice.total, currency)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Mark Paid Modal */}
      {paidModalOpen && (
        <div className="jd-modal-backdrop">
          <div className="jd-modal" style={{ padding: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <span style={{ fontSize: '15px', fontWeight: 700, color: 'var(--jd-text)' }}>Mark Invoice as Paid</span>
              <button onClick={() => setPaidModalOpen(false)} className="jd-btn jd-btn-ghost jd-btn-icon jd-btn-sm">
                <X size={16} />
              </button>
            </div>
            <div style={{ marginBottom: 16 }}>
              <label className="jd-label">Payment Date</label>
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="jd-input jd-tabular"
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button onClick={() => setPaidModalOpen(false)} className="jd-btn jd-btn-secondary jd-btn-sm">
                Cancel
              </button>
              <button onClick={handleConfirmPaid} disabled={markingPaid} className="jd-btn jd-btn-primary jd-btn-sm">
                {markingPaid && <Loader2 size={13} className="jd-spinner" />}
                <span>Confirm Payment</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
