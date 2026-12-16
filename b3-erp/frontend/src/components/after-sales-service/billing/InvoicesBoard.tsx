'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Download, Plus, RefreshCw, Search } from 'lucide-react';
import {
  BillingStats,
  INVOICE_STATUS_LABEL,
  INVOICE_STATUS_TONE,
  ServiceInvoice,
  serviceBilling,
} from '@/services/service-billing.service';
import { downloadCsv, fmtDate, fmtMoney, humanise } from '@/services/warranty.service';

export type InvoicePreset = 'all' | 'payments';
const TABS = [
  { key: 'open', label: 'Open', status: 'draft,posted,partially_paid' },
  { key: 'draft', label: 'Drafts', status: 'draft' },
  { key: 'finance', label: 'In Finance', status: 'posted,partially_paid' },
  { key: 'paid', label: 'Paid', status: 'paid' },
  { key: 'all', label: 'All' },
];

/** Service invoices; the payments preset follows what Finance reports as paid or owed. */
export function InvoicesBoard({ preset = 'all' }: { preset?: InvoicePreset }) {
  const [tab, setTab] = useState(preset === 'payments' ? 'finance' : 'open');
  const [rows, setRows] = useState<ServiceInvoice[]>([]);
  const [stats, setStats] = useState<BillingStats | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const status = TABS.find((t) => t.key === tab)?.status;
      const [list, s] = await Promise.all([serviceBilling.list({ status, search: search.trim() || undefined }), serviceBilling.statistics()]);
      setRows(list);
      setStats(s);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [tab, search]);
  useEffect(() => {
    load();
  }, [load]);

  const syncAll = async () => {
    try {
      const r = await serviceBilling.syncAll();
      setNote(`${r.updated} invoice(s) updated from Finance`);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };
  const post = async (inv: ServiceInvoice) => {
    try {
      await serviceBilling.post(inv.id);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{preset === 'payments' ? 'Service Payments' : 'Service Billing'}</h1>
          <p className="text-sm text-gray-500">
            {preset === 'payments' ? 'Payments as recorded in Finance against posted service invoices' : 'Invoices for field visits, contracts and service work, posted to Finance'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/after-sales-service/billing/pending" className="px-3 py-2 text-sm rounded-lg border bg-white">To bill</Link>
          <button onClick={syncAll} className="px-3 py-2 text-sm rounded-lg border bg-white inline-flex items-center gap-1"><RefreshCw className="h-4 w-4" /> Refresh from Finance</button>
          <button
            onClick={() =>
              downloadCsv(
                'service-invoices',
                ['Invoice', 'Date', 'Customer', 'Type', 'Taxable', 'Tax', 'Total', 'Paid', 'Status', 'Finance invoice'],
                rows.map((i) => [i.invoiceNumber, i.invoiceDate.slice(0, 10), i.customerName, i.invoiceType, i.taxableAmount, i.totalTax, i.grandTotal, i.amountPaid, i.status, i.financeInvoiceNumber]),
              )
            }
            className="px-3 py-2 text-sm rounded-lg border bg-white inline-flex items-center gap-1"
          >
            <Download className="h-4 w-4" /> Export
          </button>
          <Link href="/after-sales-service/billing/create" className="px-3 py-2 text-sm rounded-lg bg-blue-600 text-white inline-flex items-center gap-1"><Plus className="h-4 w-4" /> New invoice</Link>
        </div>
      </div>
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
          {[
            ['Drafts', stats.drafts],
            ['In Finance', stats.posted],
            ['Billed', fmtMoney(stats.billed)],
            ['Collected', fmtMoney(stats.collected)],
            ['Outstanding', fmtMoney(stats.outstanding)],
            ['Overdue', stats.overdue],
          ].map(([k, v]) => (
            <div key={String(k)} className="bg-white border rounded-lg p-3"><p className="text-xs text-gray-500">{k}</p><p className="text-lg font-semibold">{v}</p></div>
          ))}
        </div>
      )}
      {note && <p className="text-sm text-green-700">{note}</p>}
      <div className="bg-white border rounded-lg">
        <div className="flex flex-wrap gap-2 items-center p-3 border-b">
          {TABS.map((t) => (
            <button key={t.key} onClick={() => setTab(t.key)} className={`px-3 py-1.5 text-sm rounded-lg ${tab === t.key ? 'bg-blue-600 text-white' : 'bg-gray-100'}`}>{t.label}</button>
          ))}
          <div className="relative flex-1 min-w-[200px]">
            <Search className="h-4 w-4 absolute left-2 top-2.5 text-gray-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Invoice, customer, Finance number…" className="w-full pl-8 pr-3 py-2 text-sm border rounded-lg" />
          </div>
          <button aria-label="Refresh" onClick={load} className="p-2 border rounded-lg"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /></button>
        </div>
        {error && <p className="p-3 text-sm text-red-600">{error}</p>}
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-left text-gray-600">
              <tr>
                <th className="px-3 py-2">Invoice</th>
                <th className="px-3 py-2">Customer</th>
                <th className="px-3 py-2">For</th>
                <th className="px-3 py-2">Total</th>
                <th className="px-3 py-2">Paid / due</th>
                <th className="px-3 py-2">Finance</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {!loading && rows.length === 0 && <tr><td colSpan={8} className="px-3 py-8 text-center text-gray-500">No invoices here.</td></tr>}
              {rows.map((i) => (
                <tr key={i.id} className="border-t">
                  <td className="px-3 py-2"><Link className="text-blue-600 font-medium" href={`/after-sales-service/billing/view/${i.id}`}>{i.invoiceNumber}</Link><span className="block text-xs text-gray-500">{fmtDate(i.invoiceDate)}</span></td>
                  <td className="px-3 py-2">{i.customerName}</td>
                  <td className="px-3 py-2 capitalize">{humanise(i.invoiceType)}</td>
                  <td className="px-3 py-2">{fmtMoney(i.grandTotal)}</td>
                  <td className="px-3 py-2">{fmtMoney(i.amountPaid)}{Number(i.balanceDue ?? 0) > 0 && i.status !== 'draft' && <span className={`block text-xs ${i.isOverdue ? 'text-red-600' : 'text-gray-500'}`}>{fmtMoney(i.balanceDue)} due {fmtDate(i.dueDate)}</span>}</td>
                  <td className="px-3 py-2">{i.financeInvoiceNumber ?? '-'}<span className="block text-xs text-gray-500">{i.financeStatus}</span></td>
                  <td className="px-3 py-2"><span className={`px-2 py-0.5 rounded text-xs ${INVOICE_STATUS_TONE[i.status]}`}>{INVOICE_STATUS_LABEL[i.status]}</span></td>
                  <td className="px-3 py-2">
                    {i.status === 'draft' && <button onClick={() => post(i)} className="px-2 py-1 text-xs rounded border hover:bg-gray-50">Post to Finance</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
