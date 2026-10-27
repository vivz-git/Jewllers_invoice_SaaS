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
  FileText,
  Calendar,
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
      // Generate blob directly via @react-pdf/renderer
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
      <div className="flex flex-col items-center justify-center p-16">
        <Loader2 className="w-8 h-8 text-indigo-600 animate-spin mb-3" />
        <p className="text-sm text-slate-500">Loading invoice details...</p>
      </div>
    );
  }

  if (error || !invoice) {
    return (
      <div className="max-w-xl mx-auto p-8 bg-white rounded-2xl border border-red-200 text-center">
        <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-slate-900">Invoice Not Found</h2>
        <p className="text-sm text-slate-600 mt-1">{error || 'This invoice does not exist or you do not have permission to view it.'}</p>
        <Link
          to="/invoices"
          className="mt-5 inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-xl text-sm font-medium"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Invoices</span>
        </Link>
      </div>
    );
  }

  const seller = invoice.seller_snapshot || {};
  const client = invoice.client_snapshot || {};
  const currency = invoice.currency || 'USD';

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Top Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <Link
          to="/invoices"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Invoices</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2.5">
          {invoice.status === 'draft' && (
            <Link
              to={`/invoices/${invoice.id}/edit`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-sm font-medium transition-colors"
            >
              <Edit2 className="w-4 h-4" />
              <span>Edit Draft</span>
            </Link>
          )}

          {invoice.status === 'sent' && (
            <button
              onClick={() => setPaidModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium transition-colors cursor-pointer shadow-sm"
            >
              <CheckCircle className="w-4 h-4" />
              <span>Mark as Paid</span>
            </button>
          )}

          <button
            onClick={handleDownloadPdf}
            disabled={downloadingPdf}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition-colors shadow-sm cursor-pointer disabled:opacity-60"
          >
            {downloadingPdf ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Generating PDF...</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                <span>Download PDF</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Immutability Banner */}
      {invoice.status !== 'draft' && (
        <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-200/80 flex items-center gap-2.5 text-xs text-slate-600">
          <Lock className="w-4 h-4 text-slate-500 flex-shrink-0" />
          <span>
            This invoice is <strong>{invoice.status.toUpperCase()}</strong> and legally locked. All business and client details shown below reflect the historical frozen snapshots.
          </span>
        </div>
      )}

      {/* Styled Printable / Read-only Invoice Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-10 space-y-8">
        {/* Header Block */}
        <div className="flex flex-col sm:flex-row justify-between items-start gap-6 border-b border-slate-100 pb-8">
          <div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              {seller.business_name || 'Business Name'}
            </h1>
            <div className="mt-2 text-xs text-slate-500 space-y-0.5">
              {seller.contact_email && <p>{seller.contact_email}</p>}
              {seller.contact_phone && <p>{seller.contact_phone}</p>}
              {seller.address_line1 && <p>{seller.address_line1}</p>}
              {seller.city && (
                <p>{[seller.city, seller.state, seller.postal_code, seller.country].filter(Boolean).join(', ')}</p>
              )}
            </div>
          </div>

          <div className="text-left sm:text-right">
            <div className="text-3xl font-black text-indigo-600 tracking-tight">INVOICE</div>
            <div className="mt-2 space-y-1 text-xs">
              <p className="font-bold text-slate-800">#{invoice.invoice_number}</p>
              <p className="text-slate-500">Issue Date: {formatDateDisplay(invoice.issue_date)}</p>
              <p className="text-slate-500">Due Date: {formatDateDisplay(invoice.due_date)}</p>
              <div className="pt-1">
                <StatusBadge status={invoice.status} isOverdue={invoice.is_overdue} />
              </div>
            </div>
          </div>
        </div>

        {/* Parties Block */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 py-2">
          <div className="bg-slate-50 rounded-xl p-4 border border-slate-100">
            <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5" />
              <span>From (Seller)</span>
            </h2>
            <p className="font-bold text-sm text-slate-900">{seller.business_name}</p>
            <p className="text-xs text-slate-600 mt-1">{seller.contact_email}</p>
            <p className="text-xs text-slate-600">{seller.contact_phone}</p>
          </div>

          <div className="bg-slate-50 rounded-xl p-4 border border-slate-100">
            <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <User className="w-3.5 h-3.5" />
              <span>Billed To (Client)</span>
            </h2>
            <p className="font-bold text-sm text-slate-900">{client.name}</p>
            <p className="text-xs text-slate-600 mt-1">{client.email}</p>
            <p className="text-xs text-slate-600">{client.phone}</p>
            {client.address_line1 && (
              <p className="text-xs text-slate-600 mt-0.5">
                {[client.address_line1, client.city, client.state, client.country].filter(Boolean).join(', ')}
              </p>
            )}
          </div>
        </div>

        {/* Line Items Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-400 uppercase">
                <th className="py-2.5 px-3">Description</th>
                <th className="py-2.5 px-3 text-right">Qty</th>
                <th className="py-2.5 px-3 text-right">Unit Price</th>
                <th className="py-2.5 px-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {(invoice.line_items || []).map((item, idx) => (
                <tr key={item.id || idx}>
                  <td className="py-3 px-3 font-medium text-slate-800">{item.description}</td>
                  <td className="py-3 px-3 text-right text-slate-600">{item.quantity}</td>
                  <td className="py-3 px-3 text-right text-slate-600">
                    {formatCurrency(item.unit_price, currency)}
                  </td>
                  <td className="py-3 px-3 text-right font-semibold text-slate-900">
                    {formatCurrency(item.line_total, currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Summary Breakdown */}
        <div className="flex justify-end pt-4 border-t border-slate-100">
          <div className="w-full max-w-xs space-y-2.5 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal:</span>
              <span className="font-medium text-slate-900">
                {formatCurrency(invoice.subtotal, currency)}
              </span>
            </div>

            {invoice.discount_amount > 0 && (
              <div className="flex justify-between text-emerald-600">
                <span>
                  Discount {invoice.discount_type === 'percentage' ? `(${invoice.discount_value / 100}%)` : ''}:
                </span>
                <span>-{formatCurrency(invoice.discount_amount, currency)}</span>
              </div>
            )}

            {invoice.tax_amount > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Tax ({invoice.tax_rate}%):</span>
                <span>{formatCurrency(invoice.tax_amount, currency)}</span>
              </div>
            )}

            <div className="pt-3 border-t border-slate-200 flex justify-between items-baseline">
              <span className="text-base font-bold text-slate-900">Total:</span>
              <span className="text-2xl font-black text-indigo-600">
                {formatCurrency(invoice.total, currency)}
              </span>
            </div>

            {invoice.status === 'paid' && invoice.payment_date && (
              <div className="mt-2 p-2 bg-emerald-50 rounded-lg text-xs text-emerald-800 font-medium text-center">
                Paid on {formatDateDisplay(invoice.payment_date)}
              </div>
            )}
          </div>
        </div>

        {/* Notes */}
        {invoice.notes && (
          <div className="pt-6 border-t border-slate-100">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
              Notes / Terms
            </h3>
            <p className="text-xs text-slate-600 whitespace-pre-wrap">{invoice.notes}</p>
          </div>
        )}
      </div>

      {/* Mark Paid Modal */}
      {paidModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <CheckCircle className="w-5 h-5 text-emerald-600" />
                <span>Mark Invoice as Paid</span>
              </h2>
              <button
                onClick={() => setPaidModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 mb-4">
              Marking <strong>{invoice.invoice_number}</strong> as paid will update your revenue records.
            </p>

            <div className="mb-5">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Payment Received Date
              </label>
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPaidModalOpen(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmPaid}
                disabled={markingPaid}
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {markingPaid && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirm Payment</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

