import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useInvoices } from '../hooks/useInvoices.js';
import { useClients } from '../hooks/useClients.js';
import StatusBadge from '../components/invoices/StatusBadge.jsx';
import { formatCurrency } from '../lib/calculations.js';
import { formatDateDisplay } from '../lib/dates.js';
import {
  FileText,
  Plus,
  Search,
  Filter,
  Eye,
  Edit2,
  Trash2,
  Loader2,
  AlertCircle,
} from 'lucide-react';

export default function InvoicesListPage() {
  const [statusFilter, setStatusFilter] = useState('all');
  const [clientFilter, setClientFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [actionError, setActionError] = useState('');

  const { clients } = useClients();
  const { invoices, loading, error, deleteDraft } = useInvoices({
    status: statusFilter,
    clientId: clientFilter,
  });

  const handleDeleteDraft = async (invoice) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete draft invoice ${invoice.invoice_number}?`
    );
    if (!confirmed) return;

    try {
      await deleteDraft(invoice.id);
    } catch (err) {
      setActionError(err.message || 'Failed to delete draft invoice.');
    }
  };

  const filteredInvoices = invoices.filter((inv) => {
    const q = searchQuery.toLowerCase();
    const invNumber = (inv.invoice_number || '').toLowerCase();
    const clientName = (inv.clients?.name || '').toLowerCase();
    return invNumber.includes(q) || clientName.includes(q);
  });

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Invoices</h1>
          <p className="text-sm text-slate-500 mt-1">
            Create, track, and manage all your client invoices.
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

      {actionError && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        {/* Search */}
        <div className="flex-1 flex items-center gap-2.5 px-3 py-2 bg-slate-50 rounded-xl border border-slate-200">
          <Search className="w-4 h-4 text-slate-400 flex-shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by invoice # or client name..."
            className="w-full text-sm bg-transparent focus:outline-none placeholder-slate-400"
          />
        </div>

        {/* Filter controls */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Status Filter */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-500">Status:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="all">All Statuses</option>
              <option value="draft">Draft</option>
              <option value="sent">Sent</option>
              <option value="paid">Paid</option>
              <option value="overdue">Overdue</option>
            </select>
          </div>

          {/* Client Filter */}
          {clients.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-500">Client:</span>
              <select
                value={clientFilter}
                onChange={(e) => setClientFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="">All Clients</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Invoices List / Table */}
      {loading ? (
        <div className="flex flex-col items-center justify-center p-16">
          <Loader2 className="w-8 h-8 text-indigo-600 animate-spin mb-3" />
          <p className="text-sm text-slate-500">Loading invoices...</p>
        </div>
      ) : filteredInvoices.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center">
          <FileText className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-800">
            {searchQuery || statusFilter !== 'all' || clientFilter
              ? 'No invoices match your filter criteria'
              : 'No invoices created yet'}
          </h3>
          <p className="text-sm text-slate-500 mt-1 max-w-sm mx-auto">
            {searchQuery || statusFilter !== 'all' || clientFilter
              ? 'Try clearing your search or status filter.'
              : 'Draft and issue your first invoice in minutes.'}
          </p>
          {!searchQuery && statusFilter === 'all' && !clientFilter && (
            <Link
              to="/invoices/new"
              className="mt-5 inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-medium transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Create First Invoice</span>
            </Link>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/70 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3.5 px-4 sm:px-6">Invoice #</th>
                  <th className="py-3.5 px-4">Client</th>
                  <th className="py-3.5 px-4">Issue Date</th>
                  <th className="py-3.5 px-4">Due Date</th>
                  <th className="py-3.5 px-4 text-right">Total</th>
                  <th className="py-3.5 px-4 text-center">Status</th>
                  <th className="py-3.5 px-4 sm:px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-4 px-4 sm:px-6 font-semibold text-slate-900 whitespace-nowrap">
                      <Link
                        to={`/invoices/${inv.id}`}
                        className="text-indigo-600 hover:text-indigo-800 hover:underline"
                      >
                        {inv.invoice_number}
                      </Link>
                    </td>

                    <td className="py-4 px-4 text-slate-700 whitespace-nowrap">
                      {inv.clients?.name || 'Unknown Client'}
                    </td>

                    <td className="py-4 px-4 text-slate-500 whitespace-nowrap">
                      {formatDateDisplay(inv.issue_date)}
                    </td>

                    <td className="py-4 px-4 whitespace-nowrap">
                      <span className={inv.is_overdue ? 'font-semibold text-rose-600' : 'text-slate-500'}>
                        {formatDateDisplay(inv.due_date)}
                      </span>
                    </td>

                    <td className="py-4 px-4 text-right font-bold text-slate-900 whitespace-nowrap">
                      {formatCurrency(inv.total, inv.currency)}
                    </td>

                    <td className="py-4 px-4 text-center whitespace-nowrap">
                      <StatusBadge status={inv.status} isOverdue={inv.is_overdue} />
                    </td>

                    <td className="py-4 px-4 sm:px-6 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <Link
                          to={`/invoices/${inv.id}`}
                          className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                          title="View Invoice & Download PDF"
                        >
                          <Eye className="w-4 h-4" />
                        </Link>

                        {inv.status === 'draft' && (
                          <>
                            <Link
                              to={`/invoices/${inv.id}/edit`}
                              className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                              title="Edit Draft"
                            >
                              <Edit2 className="w-4 h-4" />
                            </Link>

                            <button
                              onClick={() => handleDeleteDraft(inv)}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                              title="Delete Draft"
                            >
                              <Trash2 className="w-4 h-4" />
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
  );
}

