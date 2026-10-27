import React from 'react';
import { FileText, CheckCircle2, ShieldCheck, Database, Layers } from 'lucide-react';

export default function App() {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between font-sans">
      {/* Top Navbar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-indigo-600 rounded-lg text-white">
              <FileText className="w-5 h-5" />
            </div>
            <span className="text-xl font-bold tracking-tight text-slate-900">
              Invoice<span className="text-indigo-600">Desk</span>
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs font-medium px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Phase 0 Ready</span>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-12 flex-1 w-full">
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-8 sm:p-10 mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-indigo-50 text-indigo-700 text-xs font-semibold mb-4">
            <Layers className="w-4 h-4" />
            Architecture Foundation Initialized
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight mb-3">
            Welcome to InvoiceDesk
          </h1>
          <p className="text-base text-slate-600 max-w-2xl leading-relaxed">
            The foundation for InvoiceDesk has been initialized with React 19, Vite,
            Tailwind CSS v4, and Supabase integration. The project is prepared for Phase 1 database migrations.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-8 pt-8 border-t border-slate-100">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/60">
              <div className="flex items-center gap-2 text-slate-900 font-semibold mb-1">
                <ShieldCheck className="w-4 h-4 text-indigo-600" />
                <span>Security First</span>
              </div>
              <p className="text-xs text-slate-500 leading-normal">
                Strict Row Level Security and composite foreign keys to isolate tenant data.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/60">
              <div className="flex items-center gap-2 text-slate-900 font-semibold mb-1">
                <Database className="w-4 h-4 text-indigo-600" />
                <span>Atomic Integrity</span>
              </div>
              <p className="text-xs text-slate-500 leading-normal">
                PostgreSQL transactional RPC to calculate totals and lock numbering sequences.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/60">
              <div className="flex items-center gap-2 text-slate-900 font-semibold mb-1">
                <FileText className="w-4 h-4 text-indigo-600" />
                <span>Historical Snapshots</span>
              </div>
              <p className="text-xs text-slate-500 leading-normal">
                Seller and client data frozen in JSONB snapshots upon issuing invoices.
              </p>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="max-w-6xl mx-auto px-4 text-center text-xs text-slate-500">
          InvoiceDesk MVP &bull; Version 0.2 Implementation
        </div>
      </footer>
    </div>
  );
}
