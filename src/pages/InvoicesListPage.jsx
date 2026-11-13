import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useInvoices } from '../hooks/useInvoices.js';
import { useJewelleryInvoices } from '../hooks/useJewelleryInvoices.js';
import { useClients } from '../hooks/useClients.js';
import StatusBadge from '../components/invoices/StatusBadge.jsx';
import { formatCurrency } from '../lib/calculations.js';
import { formatPaiseToRupees } from '../lib/jewelleryCalculations.js';
import { formatDateDisplay } from '../lib/dates.js';
import {
  FileText,
  Search,
  Eye,
  Edit2,
  Trash2,
  Loader2,
  AlertCircle,
  Gem,
  Phone,
} from 'lucide-react';

function JwlPaymentBadge({ inv }) {
  const isDraft = inv.status === 'draft';
  if (isDraft) return <span className="jd-badge jd-badge-draft">Draft</span>;
  if (inv.payment_status === 'paid') return <span className="jd-badge jd-badge-paid">Paid</span>;
  if (inv.payment_status === 'partially_paid') return <span className="jd-badge jd-badge-partial">Partial</span>;
  return <span className="jd-badge jd-badge-issued">Unpaid</span>;
}

export default function InvoicesListPage() {
  const [activeTab, setActiveTab] = useState('jewellery');

  const [standardStatusFilter, setStandardStatusFilter] = useState('all');
  const [standardClientFilter, setStandardClientFilter] = useState('');
  const [standardSearchQuery, setStandardSearchQuery] = useState('');
  const [standardActionError, setStandardActionError] = useState('');

  const [jewelleryStatusFilter, setJewelleryStatusFilter] = useState('all');
  const [jewellerySearchQuery, setJewellerySearchQuery] = useState('');
  const [jewelleryActionError, setJewelleryActionError] = useState('');

  const { clients } = useClients();

  const {
    invoices: standardInvoices,
    loading: standardLoading,
    deleteDraft: deleteStandardDraft,
  } = useInvoices({
    status: standardStatusFilter,
    clientId: standardClientFilter,
  });

  const {
    invoices: jewelleryInvoices,
    loading: jewelleryLoading,
    deleteDraft: deleteJewelleryDraft,
  } = useJewelleryInvoices({
    status: jewelleryStatusFilter,
  });

  const handleDeleteStandardDraft = async (invoice) => {
    const confirmed = window.confirm(
      `Delete draft invoice ${invoice.invoice_number}?`
    );
    if (!confirmed) return;
    try {
      await deleteStandardDraft(invoice.id);
    } catch (err) {
      setStandardActionError(err.message || 'Failed to delete draft invoice.');
    }
  };

  const handleDeleteJewelleryDraft = async (invoice) => {
    const confirmed = window.confirm(
      `Delete draft jewellery bill ${invoice.invoice_number}?`
    );
    if (!confirmed) return;
    try {
      await deleteJewelleryDraft(invoice.id);
    } catch (err) {
      setJewelleryActionError(err.message || 'Failed to delete draft bill.');
    }
  };

  const filteredStandardInvoices = standardInvoices.filter((inv) => {
    const q = standardSearchQuery.toLowerCase();
    return (
      (inv.invoice_number || '').toLowerCase().includes(q) ||
      (inv.clients?.name || '').toLowerCase().includes(q)
    );
  });

  const filteredJewelleryInvoices = jewelleryInvoices.filter((inv) => {
    const q = jewellerySearchQuery.toLowerCase();
    return (
      (inv.invoice_number || '').toLowerCase().includes(q) ||
      (inv.client?.name || inv.client_snapshot?.name || '').toLowerCase().includes(q) ||
      (inv.client?.phone || inv.client_snapshot?.phone || '').toLowerCase().includes(q)
    );
  });

  const totalJewelleryBills = jewelleryInvoices.length;
  const totalIssuedSalesPaise = jewelleryInvoices
    .filter((inv) => inv.status === 'issued')
    .reduce((sum, inv) => sum + (inv.final_total_paise || 0), 0);
  const totalOutstandingPaise = jewelleryInvoices
    .filter((inv) => inv.status === 'issued')
    .reduce(
      (sum, inv) => sum + Math.max(0, (inv.final_total_paise || 0) - (inv.amount_paid_paise || 0)),
      0
    );

  const tabStyle = (active) => ({
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    padding: '10px 16px',
    fontSize: '13px',
    fontWeight: active ? 600 : 500,
    color: active ? 'var(--jd-forest)' : 'var(--jd-text-secondary)',
    background: 'transparent',
    border: 'none',
    borderBottom: active ? '2px solid var(--jd-forest)' : '2px solid transparent',
    cursor: 'pointer',
    transition: 'color var(--jd-transition), border-color var(--jd-transition)',
    whiteSpace: 'nowrap',
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 className="jd-page-heading">Invoices &amp; Bills</h1>
          <p style={{ fontSize: '12.5px', color: 'var(--jd-text-muted)', marginTop: 3 }}>
            Jewellery bills, tax invoices, drafts and customer payments.
          </p>
        </div>
        {activeTab === 'jewellery' ? (
          <Link to="/billing" className="jd-btn jd-btn-primary">
            <Gem size={14} /> New Jewellery Bill
          </Link>
        ) : (
          <Link to="/invoices/new" className="jd-btn jd-btn-secondary">
            New Generic Invoice
          </Link>
        )}
      </div>

      {/* Tabs */}
      <div style={{ borderBottom: '1px solid var(--jd-border)', display: 'flex', gap: 0 }}>
        <button type="button" style={tabStyle(activeTab === 'jewellery')} onClick={() => setActiveTab('jewellery')}>
          <Gem size={13} style={{ color: activeTab === 'jewellery' ? 'var(--jd-brass)' : 'var(--jd-text-muted)' }} />
          Jewellery Bills
          <span className="jd-badge jd-badge-draft" style={{ marginLeft: 4 }}>{jewelleryInvoices.length}</span>
        </button>
        <button type="button" style={tabStyle(activeTab === 'standard')} onClick={() => setActiveTab('standard')}>
          <FileText size={13} />
          Generic Invoices
          <span className="jd-badge jd-badge-draft" style={{ marginLeft: 4 }}>{standardInvoices.length}</span>
        </button>
      </div>

      {/* ── JEWELLERY TAB ── */}
      {activeTab === 'jewellery' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

          {/* Quick metrics */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '10px' }}>
            {[
              { label: 'Total Bills', value: totalJewelleryBills },
              { label: 'Issued Sales', value: formatPaiseToRupees(totalIssuedSalesPaise), tabular: true },
              { label: 'Outstanding', value: formatPaiseToRupees(totalOutstandingPaise), tabular: true, danger: totalOutstandingPaise > 0 },
            ].map(({ label, value, tabular, danger }) => (
              <div key={label} className="jd-card" style={{ padding: '12px 16px' }}>
                <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--jd-text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 4 }}>
                  {label}
                </div>
                <div
                  className={tabular ? 'jd-tabular' : ''}
                  style={{ fontSize: '18px', fontWeight: 700, color: danger ? 'var(--jd-danger)' : 'var(--jd-text)' }}
                >
                  {value}
                </div>
              </div>
            ))}
          </div>

          {jewelleryActionError && (
            <div className="jd-alert jd-alert-error">
              <AlertCircle size={14} style={{ flexShrink: 0 }} />
              <span>{jewelleryActionError}</span>
            </div>
          )}

          {/* Search & filter */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
            <div style={{
              flex: 1, minWidth: 220,
              display: 'flex', alignItems: 'center', gap: 8,
              background: 'var(--jd-surface)', border: '1px solid var(--jd-border)',
              borderRadius: 'var(--jd-radius-md)', padding: '7px 12px',
            }}>
              <Search size={13} style={{ color: 'var(--jd-text-muted)', flexShrink: 0 }} />
              <input
                type="text"
                value={jewellerySearchQuery}
                onChange={(e) => setJewellerySearchQuery(e.target.value)}
                placeholder="Search by invoice #, customer name or phone…"
                style={{
                  flex: 1, background: 'transparent', border: 'none', outline: 'none',
                  fontSize: '13px', color: 'var(--jd-text)',
                }}
              />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <label className="jd-label" style={{ marginBottom: 0, whiteSpace: 'nowrap' }}>Status</label>
              <select
                value={jewelleryStatusFilter}
                onChange={(e) => setJewelleryStatusFilter(e.target.value)}
                className="jd-input jd-select jd-input-sm"
                style={{ width: 'auto', minWidth: 140 }}
              >
                <option value="all">All Invoices</option>
                <option value="draft">Drafts Only</option>
                <option value="issued">Issued (All)</option>
                <option value="unpaid">Unpaid</option>
                <option value="partially_paid">Partially Paid</option>
                <option value="paid">Fully Paid</option>
              </select>
            </div>
          </div>

          {/* Table */}
          {jewelleryLoading ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '48px 16px' }}>
              <Loader2 size={24} style={{ color: 'var(--jd-brass)', animation: 'jd-spin 0.7s linear infinite', marginBottom: 10 }} />
              <p style={{ fontSize: '13px', color: 'var(--jd-text-secondary)' }}>Loading jewellery bills…</p>
            </div>
          ) : filteredJewelleryInvoices.length === 0 ? (
            <div className="jd-card" style={{ padding: '48px 24px', textAlign: 'center' }}>
              <Gem size={32} style={{ color: 'var(--jd-border)', margin: '0 auto 12px' }} />
              <p style={{ fontSize: '14px', fontWeight: 600, color: 'var(--jd-text)', marginBottom: 6 }}>No jewellery bills found</p>
              <p style={{ fontSize: '12.5px', color: 'var(--jd-text-muted)', maxWidth: 320, margin: '0 auto 16px' }}>
                {jewellerySearchQuery || jewelleryStatusFilter !== 'all'
                  ? 'No bills match your current search or filter.'
                  : 'Start billing gold jewellery with multi-item weights, rates, and automated GST calculations.'}
              </p>
              {!jewellerySearchQuery && jewelleryStatusFilter === 'all' && (
                <Link to="/billing" className="jd-btn jd-btn-primary jd-btn-sm">
                  <Gem size={13} /> Create First Jewellery Bill
                </Link>
              )}
            </div>
          ) : (
            <div className="jd-card" style={{ overflow: 'hidden' }}>
              <div style={{ overflowX: 'auto' }}>
                <table className="jd-table">
                  <thead>
                    <tr>
                      <th>Invoice #</th>
                      <th>Customer</th>
                      <th>Date</th>
                      <th style={{ textAlign: 'center' }}>Status</th>
                      <th style={{ textAlign: 'right' }}>Total</th>
                      <th style={{ textAlign: 'right' }}>Paid</th>
                      <th style={{ textAlign: 'right' }}>Balance</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredJewelleryInvoices.map((inv) => {
                      const isDraft = inv.status === 'draft';
                      const amountPaid = inv.amount_paid_paise || 0;
                      const balance = Math.max(0, (inv.final_total_paise || 0) - amountPaid);
                      const customerName = inv.client?.name || inv.client_snapshot?.name || 'Walk-in Customer';
                      const customerPhone = inv.client?.phone || inv.client_snapshot?.phone;

                      return (
                        <tr key={inv.id}>
                          <td>
                            <Link
                              to={`/jewellery/invoices/${inv.id}`}
                              className="jd-tabular"
                              style={{ fontWeight: 600, fontSize: '12.5px', color: 'var(--jd-forest)', textDecoration: 'none' }}
                            >
                              {inv.invoice_number}
                            </Link>
                          </td>
                          <td>
                            <div style={{ fontWeight: 500 }}>{customerName}</div>
                            {customerPhone && (
                              <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: '11.5px', color: 'var(--jd-text-muted)', marginTop: 2 }}>
                                <Phone size={10} />
                                <span className="jd-tabular">{customerPhone}</span>
                              </div>
                            )}
                          </td>
                          <td className="jd-tabular" style={{ fontSize: '12px', color: 'var(--jd-text-secondary)', whiteSpace: 'nowrap' }}>
                            {inv.issue_date}
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <JwlPaymentBadge inv={inv} />
                          </td>
                          <td className="jd-tabular" style={{ textAlign: 'right', fontWeight: 600, whiteSpace: 'nowrap' }}>
                            {formatPaiseToRupees(inv.final_total_paise)}
                          </td>
                          <td className="jd-tabular" style={{ textAlign: 'right', color: 'var(--jd-success)', whiteSpace: 'nowrap' }}>
                            {isDraft ? '—' : formatPaiseToRupees(amountPaid)}
                          </td>
                          <td className="jd-tabular" style={{ textAlign: 'right', fontWeight: 600, whiteSpace: 'nowrap' }}>
                            {isDraft ? (
                              <span style={{ color: 'var(--jd-text-muted)' }}>—</span>
                            ) : balance > 0 ? (
                              <span style={{ color: 'var(--jd-danger)' }}>{formatPaiseToRupees(balance)}</span>
                            ) : (
                              <span style={{ color: 'var(--jd-text-muted)' }}>₹0.00</span>
                            )}
                          </td>
                          <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 4 }}>
                              <Link
                                to={`/jewellery/invoices/${inv.id}`}
                                className="jd-btn jd-btn-ghost jd-btn-icon jd-btn-sm"
                                title="View Bill"
                              >
                                <Eye size={14} />
                              </Link>
                              {isDraft && (
                                <>
                                  <Link
                                    to={`/billing?draftId=${inv.id}`}
                                    className="jd-btn jd-btn-ghost jd-btn-icon jd-btn-sm"
                                    title="Edit Draft"
                                  >
                                    <Edit2 size={14} />
                                  </Link>
                                  <button
                                    onClick={() => handleDeleteJewelleryDraft(inv)}
                                    className="jd-btn jd-btn-ghost jd-btn-icon jd-btn-sm"
                                    title="Delete Draft"
                                    style={{ color: 'var(--jd-danger)' }}
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── STANDARD TAB ── */}
      {activeTab === 'standard' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

          {standardActionError && (
            <div className="jd-alert jd-alert-error">
              <AlertCircle size={14} style={{ flexShrink: 0 }} />
              <span>{standardActionError}</span>
            </div>
          )}

          {/* Search & filter */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
            <div style={{
              flex: 1, minWidth: 220,
              display: 'flex', alignItems: 'center', gap: 8,
              background: 'var(--jd-surface)', border: '1px solid var(--jd-border)',
              borderRadius: 'var(--jd-radius-md)', padding: '7px 12px',
            }}>
              <Search size={13} style={{ color: 'var(--jd-text-muted)', flexShrink: 0 }} />
              <input
                type="text"
                value={standardSearchQuery}
                onChange={(e) => setStandardSearchQuery(e.target.value)}
                placeholder="Search by invoice # or client name…"
                style={{ flex: 1, background: 'transparent', border: 'none', outline: 'none', fontSize: '13px', color: 'var(--jd-text)' }}
              />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <label className="jd-label" style={{ marginBottom: 0 }}>Status</label>
              <select
                value={standardStatusFilter}
                onChange={(e) => setStandardStatusFilter(e.target.value)}
                className="jd-input jd-select jd-input-sm"
                style={{ width: 'auto', minWidth: 130 }}
              >
                <option value="all">All Statuses</option>
                <option value="draft">Draft</option>
                <option value="sent">Sent (Unpaid)</option>
                <option value="paid">Paid</option>
              </select>
            </div>
            {clients.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <label className="jd-label" style={{ marginBottom: 0 }}>Client</label>
                <select
                  value={standardClientFilter}
                  onChange={(e) => setStandardClientFilter(e.target.value)}
                  className="jd-input jd-select jd-input-sm"
                  style={{ width: 'auto', minWidth: 150, maxWidth: 180 }}
                >
                  <option value="">All Clients</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {standardLoading ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '48px 16px' }}>
              <Loader2 size={24} style={{ color: 'var(--jd-forest)', animation: 'jd-spin 0.7s linear infinite', marginBottom: 10 }} />
              <p style={{ fontSize: '13px', color: 'var(--jd-text-secondary)' }}>Loading invoices…</p>
            </div>
          ) : filteredStandardInvoices.length === 0 ? (
            <div className="jd-card" style={{ padding: '48px 24px', textAlign: 'center' }}>
              <FileText size={32} style={{ color: 'var(--jd-border)', margin: '0 auto 12px' }} />
              <p style={{ fontSize: '14px', fontWeight: 600, color: 'var(--jd-text)', marginBottom: 6 }}>No generic invoices found</p>
              <p style={{ fontSize: '12.5px', color: 'var(--jd-text-muted)', maxWidth: 320, margin: '0 auto 16px' }}>
                {standardSearchQuery || standardStatusFilter !== 'all' || standardClientFilter
                  ? 'No invoices match your search or filter.'
                  : 'Create generic service invoices using standard quantity and rate lines.'}
              </p>
              {!standardSearchQuery && standardStatusFilter === 'all' && !standardClientFilter && (
                <Link to="/invoices/new" className="jd-btn jd-btn-secondary jd-btn-sm">
                  Create First Invoice
                </Link>
              )}
            </div>
          ) : (
            <div className="jd-card" style={{ overflow: 'hidden' }}>
              <div style={{ overflowX: 'auto' }}>
                <table className="jd-table">
                  <thead>
                    <tr>
                      <th>Invoice #</th>
                      <th>Client</th>
                      <th>Issue Date</th>
                      <th>Due Date</th>
                      <th style={{ textAlign: 'right' }}>Total</th>
                      <th style={{ textAlign: 'center' }}>Status</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredStandardInvoices.map((inv) => (
                      <tr key={inv.id}>
                        <td>
                          <Link
                            to={`/invoices/${inv.id}`}
                            className="jd-tabular"
                            style={{ fontWeight: 600, fontSize: '12.5px', color: 'var(--jd-forest)', textDecoration: 'none' }}
                          >
                            {inv.invoice_number}
                          </Link>
                        </td>
                        <td style={{ color: 'var(--jd-text)', fontWeight: 500 }}>
                          {inv.clients?.name || 'Unknown Client'}
                        </td>
                        <td style={{ fontSize: '12px', color: 'var(--jd-text-secondary)', whiteSpace: 'nowrap' }}>
                          {formatDateDisplay(inv.issue_date)}
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <span style={{ fontSize: '12px', fontWeight: inv.is_overdue ? 600 : 400, color: inv.is_overdue ? 'var(--jd-danger)' : 'var(--jd-text-secondary)' }}>
                            {formatDateDisplay(inv.due_date)}
                          </span>
                        </td>
                        <td className="jd-tabular" style={{ textAlign: 'right', fontWeight: 600, whiteSpace: 'nowrap' }}>
                          {formatCurrency(inv.total, inv.currency)}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <StatusBadge status={inv.status} isOverdue={inv.is_overdue} />
                        </td>
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 4 }}>
                            <Link
                              to={`/invoices/${inv.id}`}
                              className="jd-btn jd-btn-ghost jd-btn-icon jd-btn-sm"
                              title="View Invoice"
                            >
                              <Eye size={14} />
                            </Link>
                            {inv.status === 'draft' && (
                              <>
                                <Link
                                  to={`/invoices/${inv.id}/edit`}
                                  className="jd-btn jd-btn-ghost jd-btn-icon jd-btn-sm"
                                  title="Edit Draft"
                                >
                                  <Edit2 size={14} />
                                </Link>
                                <button
                                  onClick={() => handleDeleteStandardDraft(inv)}
                                  className="jd-btn jd-btn-ghost jd-btn-icon jd-btn-sm"
                                  title="Delete Draft"
                                  style={{ color: 'var(--jd-danger)' }}
                                >
                                  <Trash2 size={14} />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
