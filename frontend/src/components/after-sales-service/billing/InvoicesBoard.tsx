'use client';

import { DataGrid } from '@/components/data-grid';
import { Button, buttonVariants } from '@/components/ui/button';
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
    <div className="space-y-3">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">{preset === 'payments' ? 'Service Payments' : 'Service Billing'}</h1>
          <p className="text-sm text-gray-500">
            {preset === 'payments' ? 'Payments as recorded in Finance against posted service invoices' : 'Invoices for field visits, contracts and service work, posted to Finance'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/after-sales-service/billing/pending" className={buttonVariants({ variant: 'outline' })}>To bill</Link>
          <Button variant="outline" onClick={syncAll}><RefreshCw /> Refresh from Finance</Button>
          <Button
            variant="outline"
            onClick={() =>
              downloadCsv(
                'service-invoices',
                ['Invoice', 'Date', 'Customer', 'Type', 'Taxable', 'Tax', 'Total', 'Paid', 'Status', 'Finance invoice'],
                rows.map((i) => [i.invoiceNumber, i.invoiceDate.slice(0, 10), i.customerName, i.invoiceType, i.taxableAmount, i.totalTax, i.grandTotal, i.amountPaid, i.status, i.financeInvoiceNumber]),
              )
            }
          >
            <Download /> Export
          </Button>
          <Link href="/after-sales-service/billing/create" className={buttonVariants()}><Plus /> New invoice</Link>
        </div>
      </div>
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
          {[
            ['Drafts', stats.drafts],
            ['In Finance', stats.posted],
            ['Billed', fmtMoney(stats.billed)],
            ['Collected', fmtMoney(stats.collected)],
            ['Outstanding', fmtMoney(stats.outstanding)],
            ['Overdue', stats.overdue],
          ].map(([k, v]) => (
            <div key={String(k)} className="bg-white border rounded-lg p-3"><p className="text-xs text-gray-500">{k}</p><p className="text-base font-semibold">{v}</p></div>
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
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Invoice, customer, Finance number…" className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm" />
          </div>
          <Button variant="ghost" size="icon" aria-label="Refresh" onClick={load}><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /></Button>
        </div>
        {error && <p className="p-3 text-sm text-red-600">{error}</p>}
        <div className="overflow-x-auto">
          <DataGrid>
            <thead className="text-gray-600">
              <tr>
                <th>Invoice</th>
                <th>Customer</th>
                <th>For</th>
                <th>Total</th>
                <th>Paid / due</th>
                <th>Finance</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {!loading && rows.length === 0 && <tr><td colSpan={8} className="text-center text-gray-500">No invoices here.</td></tr>}
              {rows.map((i) => (
                <tr key={i.id} className="border-t">
                  <td><Link className="text-blue-600 font-medium" href={`/after-sales-service/billing/view/${i.id}`}>{i.invoiceNumber}</Link><span className="block text-xs text-gray-500">{fmtDate(i.invoiceDate)}</span></td>
                  <td>{i.customerName}</td>
                  <td className="capitalize">{humanise(i.invoiceType)}</td>
                  <td>{fmtMoney(i.grandTotal)}</td>
                  <td>{fmtMoney(i.amountPaid)}{Number(i.balanceDue ?? 0) > 0 && i.status !== 'draft' && <span className={`block text-xs ${i.isOverdue ? 'text-red-600' : 'text-gray-500'}`}>{fmtMoney(i.balanceDue)} due {fmtDate(i.dueDate)}</span>}</td>
                  <td>{i.financeInvoiceNumber ?? '-'}<span className="block text-xs text-gray-500">{i.financeStatus}</span></td>
                  <td><span className={`px-2 py-0.5 rounded text-xs ${INVOICE_STATUS_TONE[i.status]}`}>{INVOICE_STATUS_LABEL[i.status]}</span></td>
                  <td>
                    {i.status === 'draft' && <Button variant="outline" size="sm" onClick={() => post(i)}>Post to Finance</Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>
    </div>
  );
}
