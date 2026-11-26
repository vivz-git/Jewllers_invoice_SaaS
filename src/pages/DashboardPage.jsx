import React from 'react';
import { Link } from 'react-router-dom';
import { useProfile } from '../hooks/useProfile.js';
import { useJewelleryInvoices } from '../hooks/useJewelleryInvoices.js';
import { useInvoices } from '../hooks/useInvoices.js';
import { formatPaiseToRupees } from '../lib/jewelleryCalculations.js';
import {
  Gem,
  ArrowRight,
  Loader2,
  Building2,
  UserPlus,
  CreditCard,
  FileText,
  Clock,
  TrendingUp,
  Receipt,
} from 'lucide-react';

function MetricCard({ label, value, sub, icon: Icon, iconColor, danger }) {
  return (
    <div className="jd-card" style={{ padding: '16px 20px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
        <span style={{
          fontSize: '11px', fontWeight: 600, color: 'var(--jd-text-secondary)',
          textTransform: 'uppercase', letterSpacing: '0.05em',
        }}>
          {label}
        </span>
        <div style={{
          width: 28, height: 28, borderRadius: 'var(--jd-radius-md)',
          background: 'var(--jd-surface-secondary)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: iconColor || 'var(--jd-brass)',
        }}>
          <Icon size={13} />
        </div>
      </div>
      <div className="jd-tabular" style={{
        fontSize: '21px', fontWeight: 700, lineHeight: 1.1, marginBottom: '4px',
        color: danger ? 'var(--jd-danger)' : 'var(--jd-text)',
      }}>
        {value}
      </div>
      {sub && (
        <div style={{ fontSize: '11.5px', color: 'var(--jd-text-muted)' }}>{sub}</div>
      )}
    </div>
  );
}

function PaymentStatusBadge({ inv }) {
  const isDraft = inv.status === 'draft';
  if (isDraft) return <span className="jd-badge jd-badge-draft">Draft</span>;
  if (inv.payment_status === 'paid') return <span className="jd-badge jd-badge-paid">Paid</span>;
  if (inv.payment_status === 'partially_paid') return <span className="jd-badge jd-badge-partial">Partial</span>;
  return <span className="jd-badge jd-badge-issued">Unpaid</span>;
}

export default function DashboardPage() {
  const { profile, loading: profileLoading } = useProfile();
  const { invoices: jewelleryInvoices, loading: jewelleryLoading } = useJewelleryInvoices();
  const { invoices: standardInvoices, loading: standardLoading } = useInvoices();

  const loading = profileLoading || jewelleryLoading || standardLoading;

  const todayStr = new Date().toISOString().split('T')[0];

  const todayIssuedInvoices = jewelleryInvoices.filter(
    (inv) => inv.status === 'issued' && inv.issue_date === todayStr
  );
  const todayIssuedSalesPaise = todayIssuedInvoices.reduce(
    (sum, inv) => sum + (inv.final_total_paise || 0), 0
  );

  const allIssuedInvoices = jewelleryInvoices.filter((inv) => inv.status === 'issued');
  const totalOutstandingPaise = allIssuedInvoices.reduce(
    (sum, inv) => sum + Math.max(0, (inv.final_total_paise || 0) - (inv.amount_paid_paise || 0)),
    0
  );

  const draftInvoicesCount = jewelleryInvoices.filter((inv) => inv.status === 'draft').length;
  const issuedInvoicesCount = allIssuedInvoices.length;
  const totalBillsCount = jewelleryInvoices.length;
  const recentJewelleryInvoices = jewelleryInvoices.slice(0, 7);

  const today = new Date();
  const dateLabel = today.toLocaleDateString('en-IN', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '64px 16px' }}>
        <Loader2 size={26} style={{ color: 'var(--jd-brass)', animation: 'jd-spin 0.7s linear infinite', marginBottom: 10 }} />
        <p style={{ fontSize: '13px', color: 'var(--jd-text-secondary)' }}>Loading dashboard…</p>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>

      {/* Onboarding banner */}
      {(!profile || !profile.business_name) && (
        <div className="jd-alert jd-alert-warning" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Building2 size={15} style={{ flexShrink: 0 }} />
            <div>
              <strong style={{ fontWeight: 700 }}>Set Up Your Jewellery Shop Profile</strong>
              <div style={{ fontSize: '12px', marginTop: 2, opacity: 0.85 }}>
                Configure shop name, GSTIN, invoice prefix and signatory before issuing bills.
              </div>
            </div>
          </div>
          <Link to="/profile" className="jd-btn jd-btn-primary jd-btn-sm">
            Configure Profile →
          </Link>
        </div>
      )}

      {/* Page heading row */}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 className="jd-page-heading">
            {profile?.business_name || 'Atharv Alankar'}
          </h1>
          <p style={{ fontSize: '12.5px', color: 'var(--jd-text-muted)', marginTop: 3 }}>{dateLabel}</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <Link to="/clients" className="jd-btn jd-btn-secondary jd-btn-sm">
            <UserPlus size={13} /> Add Customer
          </Link>
          <Link to="/billing" className="jd-btn jd-btn-primary">
            <Gem size={14} /> New Jewellery Bill
          </Link>
        </div>
      </div>

      {/* Metric cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px' }}>
        <MetricCard
          label="Today's Sales"
          value={formatPaiseToRupees(todayIssuedSalesPaise)}
          sub={`${todayIssuedInvoices.length} bill${todayIssuedInvoices.length === 1 ? '' : 's'} issued today`}
          icon={TrendingUp}
          iconColor="var(--jd-success)"
        />
        <MetricCard
          label="Outstanding"
          value={formatPaiseToRupees(totalOutstandingPaise)}
          sub="Pending customer collection"
          icon={CreditCard}
          iconColor="var(--jd-danger)"
          danger={totalOutstandingPaise > 0}
        />
        <MetricCard
          label="Total Bills"
          value={totalBillsCount}
          sub={`${issuedInvoicesCount} issued · ${draftInvoicesCount} draft`}
          icon={Receipt}
          iconColor="var(--jd-forest)"
        />
        <MetricCard
          label="Pending Drafts"
          value={draftInvoicesCount}
          sub="Unfinalized counter bills"
          icon={Clock}
          iconColor="var(--jd-warning)"
        />
      </div>

      {/* Recent bills table */}
      <div className="jd-card" style={{ overflow: 'hidden' }}>
        <div style={{
          padding: '14px 20px',
          borderBottom: '1px solid var(--jd-border)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Gem size={13} style={{ color: 'var(--jd-brass)' }} />
            <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--jd-text)' }}>Recent Jewellery Bills</span>
          </div>
          <Link
            to="/invoices"
            style={{
              fontSize: '12px', fontWeight: 600, color: 'var(--jd-forest)',
              display: 'flex', alignItems: 'center', gap: 4, textDecoration: 'none',
            }}
          >
            View All <ArrowRight size={11} />
          </Link>
        </div>

        {recentJewelleryInvoices.length === 0 ? (
          <div style={{ padding: '48px 24px', textAlign: 'center' }}>
            <Gem size={32} style={{ color: 'var(--jd-border)', margin: '0 auto 12px' }} />
            <p style={{ fontSize: '14px', fontWeight: 600, color: 'var(--jd-text)', marginBottom: 6 }}>
              No jewellery bills yet
            </p>
            <p style={{ fontSize: '12.5px', color: 'var(--jd-text-muted)', marginBottom: 16, maxWidth: 320, margin: '0 auto 16px' }}>
              Create your first bill to see sales metrics and customer payment history.
            </p>
            <Link to="/billing" className="jd-btn jd-btn-primary jd-btn-sm">
              <Gem size={13} /> Create First Bill
            </Link>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="jd-table">
              <thead>
                <tr>
                  <th>Invoice #</th>
                  <th>Customer</th>
                  <th>Date</th>
                  <th style={{ textAlign: 'center' }}>Status</th>
                  <th style={{ textAlign: 'right' }}>Total</th>
                  <th style={{ textAlign: 'right' }}>Balance</th>
                  <th style={{ textAlign: 'right' }}></th>
                </tr>
              </thead>
              <tbody>
                {recentJewelleryInvoices.map((inv) => {
                  const isDraft = inv.status === 'draft';
                  const balance = Math.max(0, (inv.final_total_paise || 0) - (inv.amount_paid_paise || 0));
                  const customerName = inv.client?.name || inv.client_snapshot?.name || 'Walk-in Customer';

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
                      <td style={{ fontWeight: 500 }}>{customerName}</td>
                      <td className="jd-tabular" style={{ fontSize: '12px', color: 'var(--jd-text-secondary)' }}>
                        {inv.issue_date}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <PaymentStatusBadge inv={inv} />
                      </td>
                      <td className="jd-tabular" style={{ textAlign: 'right', fontWeight: 600 }}>
                        {formatPaiseToRupees(inv.final_total_paise)}
                      </td>
                      <td className="jd-tabular" style={{ textAlign: 'right', fontWeight: 600 }}>
                        {isDraft ? (
                          <span style={{ color: 'var(--jd-text-muted)' }}>—</span>
                        ) : balance > 0 ? (
                          <span style={{ color: 'var(--jd-danger)' }}>{formatPaiseToRupees(balance)}</span>
                        ) : (
                          <span style={{ color: 'var(--jd-success)' }}>Nil</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <Link
                          to={isDraft ? `/billing?draftId=${inv.id}` : `/jewellery/invoices/${inv.id}`}
                          style={{ fontSize: '12px', fontWeight: 600, color: 'var(--jd-forest)', textDecoration: 'none' }}
                        >
                          {isDraft ? 'Edit →' : 'View →'}
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Quick actions */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
        <Link to="/billing" className="jd-btn jd-btn-secondary jd-btn-sm">
          <Gem size={13} /> New Bill
        </Link>
        <Link to="/clients" className="jd-btn jd-btn-secondary jd-btn-sm">
          <UserPlus size={13} /> Add Customer
        </Link>
        <Link to="/invoices" className="jd-btn jd-btn-secondary jd-btn-sm">
          <FileText size={13} /> All Invoices
        </Link>
      </div>

      {/* Standard invoices notice */}
      {standardInvoices.length > 0 && (
        <div className="jd-card" style={{
          padding: '14px 20px', display: 'flex', alignItems: 'center',
          justifyContent: 'space-between', gap: 12,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <FileText size={13} style={{ color: 'var(--jd-text-secondary)' }} />
            <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--jd-text)' }}>
              Standard Service Invoices
            </span>
            <span style={{ fontSize: '12px', color: 'var(--jd-text-muted)' }}>
              {standardInvoices.length} generic invoice{standardInvoices.length !== 1 ? 's' : ''}
            </span>
          </div>
          <Link to="/invoices" style={{ fontSize: '12px', fontWeight: 600, color: 'var(--jd-forest)', textDecoration: 'none' }}>
            View →
          </Link>
        </div>
      )}
    </div>
  );
}
