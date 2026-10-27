import React from 'react';
import { Link } from 'react-router-dom';
import { useInvoices } from '../hooks/useInvoices.js';
import { useProfile } from '../hooks/useProfile.js';
import StatusBadge from '../components/invoices/StatusBadge.jsx';
import { formatCurrency } from '../lib/calculations.js';
import { formatDateDisplay } from '../lib/dates.js';
import {
  FileText,
  DollarSign,
  AlertTriangle,
  CheckCircle2,
  Plus,
  ArrowRight,
  Loader2,
  Building2,
  Clock,
} from 'lucide-react';

export default function DashboardPage() {
  const { profile, loading: profileLoading } = useProfile();
  const { invoices, loading: invoicesLoading } = useInvoices();

  const loading = profileLoading || invoicesLoading;

  // Aggregate metrics partitioned strictly by currency
  const currencyGroups = {};

  invoices.forEach((inv) => {
    const curr = inv.currency || 'USD';
    if (!currencyGroups[curr]) {
      currencyGroups[curr] = {
        currency: curr,
        totalInvoices: 0,
        paidAmount: 0,
        paidCount: 0,
        outstandingAmount: 0,
        outstandingCount: 0,
        overdueAmount: 0,
        overdueCount: 0,
      };
    }

    const group = currencyGroups[curr];
    group.totalInvoices += 1;

    if (inv.status === 'paid') {
      group.paidAmount += inv.total || 0;
      group.paidCount += 1;
    } else if (inv.status === 'sent') {
      group.outstandingAmount += inv.total || 0;
      group.outstandingCount += 1;

      if (inv.is_overdue) {
        group.overdueAmount += inv.total || 0;
        group.overdueCount += 1;
      }
    }
  });

  const currencies = Object.keys(currencyGroups);
  const primaryCurrency = profile?.default_currency || 'USD';

  // Recent 5 invoices
  const recentInvoices = invoices.slice(0, 5);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-16">
        <Loader2 className="w-8 h-8 text-indigo-600 animate-spin mb-3" />
        <p className="text-sm text-slate-500">Loading dashboard metrics...</p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Onboarding Banner if Profile is Missing */}
      {!profile && (
        <div className="p-5 rounded-2xl bg-indigo-50 border border-indigo-200/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-sm">
          <div className="flex items-start gap-3.5">
            <div className="p-2.5 bg-indigo-600 text-white rounded-xl">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Set Up Your Business Profile</h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Configure your business name, contact information, and default currency before issuing your first invoice.
              </p>
            </div>
          </div>
          <Link
            to="/profile"
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-colors whitespace-nowrap"
          >
            Configure Profile &rarr;
          </Link>
        </div>
      )}

      {/* Top Welcome & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Dashboard</h1>
          <p className="text-sm text-slate-500 mt-1">
            Financial summary and invoice status overview.
          </p>
        </div>
        <Link
          to="/invoices/new"
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-medium text-sm shadow-sm transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>New Invoice</span>
        </Link>
      </div>

      {/* Financial Overview Cards (Partitioned by Currency) */}
      {currencies.length === 0 ? (
        // Empty State Metrics Card
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
            <div className="flex items-center justify-between text-slate-500 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Paid Revenue</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            </div>
            <div className="text-2xl font-extrabold text-slate-900">
              {formatCurrency(0, primaryCurrency)}
            </div>
            <p className="text-xs text-slate-400 mt-1">0 paid invoices</p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
            <div className="flex items-center justify-between text-slate-500 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Outstanding</span>
              <Clock className="w-4 h-4 text-blue-500" />
            </div>
            <div className="text-2xl font-extrabold text-slate-900">
              {formatCurrency(0, primaryCurrency)}
            </div>
            <p className="text-xs text-slate-400 mt-1">0 pending invoices</p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
            <div className="flex items-center justify-between text-slate-500 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Overdue</span>
              <AlertTriangle className="w-4 h-4 text-rose-500" />
            </div>
            <div className="text-2xl font-extrabold text-slate-900">
              {formatCurrency(0, primaryCurrency)}
            </div>
            <p className="text-xs text-slate-400 mt-1">0 overdue invoices</p>
          </div>
        </div>
      ) : (
        // Currencies Grouped
        currencies.map((curr) => {
          const stats = currencyGroups[curr];
          return (
            <div key={curr} className="space-y-3">
              {currencies.length > 1 && (
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1">
                  Totals in {curr}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                {/* Paid */}
                <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
                  <div className="flex items-center justify-between text-slate-500 mb-2">
                    <span className="text-xs font-semibold uppercase tracking-wider">Paid Revenue</span>
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  </div>
                  <div className="text-2xl font-extrabold text-emerald-600">
                    {formatCurrency(stats.paidAmount, curr)}
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    {stats.paidCount} {stats.paidCount === 1 ? 'invoice' : 'invoices'} settled
                  </p>
                </div>

                {/* Outstanding */}
                <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
                  <div className="flex items-center justify-between text-slate-500 mb-2">
                    <span className="text-xs font-semibold uppercase tracking-wider">Outstanding</span>
                    <Clock className="w-4 h-4 text-blue-500" />
                  </div>
                  <div className="text-2xl font-extrabold text-slate-900">
                    {formatCurrency(stats.outstandingAmount, curr)}
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    {stats.outstandingCount} {stats.outstandingCount === 1 ? 'invoice' : 'invoices'} pending payment
                  </p>
                </div>

                {/* Overdue */}
                <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
                  <div className="flex items-center justify-between text-slate-500 mb-2">
                    <span className="text-xs font-semibold uppercase tracking-wider">Overdue</span>
                    <AlertTriangle className="w-4 h-4 text-rose-500" />
                  </div>
                  <div className={`text-2xl font-extrabold ${stats.overdueAmount > 0 ? 'text-rose-600' : 'text-slate-900'}`}>
                    {formatCurrency(stats.overdueAmount, curr)}
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    {stats.overdueCount} {stats.overdueCount === 1 ? 'invoice' : 'invoices'} past due date
                  </p>
                </div>
              </div>
            </div>
          );
        })
      )}

      {/* Recent Invoices Section */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Recent Invoices</h2>
            <p className="text-xs text-slate-500 mt-0.5">Your latest issued and draft invoices.</p>
          </div>
          <Link
            to="/invoices"
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
          >
            <span>View all</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {recentInvoices.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No invoices created yet.{' '}
            <Link to="/invoices/new" className="text-indigo-600 font-semibold hover:underline">
              Create your first invoice
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/50 text-xs font-semibold text-slate-400 uppercase">
                  <th className="py-3 px-6">Invoice #</th>
                  <th className="py-3 px-4">Client</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-6 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {recentInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3.5 px-6 font-semibold text-indigo-600">
                      <Link to={`/invoices/${inv.id}`} className="hover:underline">
                        {inv.invoice_number}
                      </Link>
                    </td>
                    <td className="py-3.5 px-4 text-slate-700">
                      {inv.clients?.name || 'Client'}
                    </td>
                    <td className="py-3.5 px-4 text-slate-500">
                      {formatDateDisplay(inv.due_date)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-bold text-slate-900">
                      {formatCurrency(inv.total, inv.currency)}
                    </td>
                    <td className="py-3.5 px-6 text-right">
                      <StatusBadge status={inv.status} isOverdue={inv.is_overdue} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

