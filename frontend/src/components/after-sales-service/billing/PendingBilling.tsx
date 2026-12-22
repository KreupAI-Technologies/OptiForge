'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PendingBilling as Pending, serviceBilling } from '@/services/service-billing.service';
import { fmtDate, fmtMoney, humanise } from '@/services/warranty.service';

/** Work done but not yet billed: completed billable field visits and contract instalments. */
export function PendingBilling() {
  const router = useRouter();
  const [data, setData] = useState<Pending | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(() => {
    serviceBilling.pending().then(setData).catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  const bill = async (key: string, fn: () => Promise<{ id: string }>) => {
    setBusy(key);
    setError(null);
    try {
      const inv = await fn();
      router.push(`/after-sales-service/billing/view/${inv.id}`);
    } catch (e: any) {
      setError(e.message);
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">To Bill</h1>
          <p className="text-sm text-gray-500">Completed billable visits and contract instalments without an invoice</p>
        </div>
        <Link href="/after-sales-service/billing" className="px-3 py-2 text-sm rounded-lg border bg-white">All invoices</Link>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {!data ? (
        <p className="text-gray-500">Loading…</p>
      ) : (
        <>
          <div className="bg-white border rounded-lg">
            <h2 className="font-semibold px-4 py-3 border-b">Field visits ({data.totals.jobs} · {fmtMoney(data.totals.jobValue)})</h2>
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-left text-gray-600"><tr><th className="px-3 py-2">Job</th><th className="px-3 py-2">Customer</th><th className="px-3 py-2">Completed</th><th className="px-3 py-2">Work</th><th className="px-3 py-2">Cost</th><th /></tr></thead>
              <tbody>
                {(data.fieldJobs ?? []).length === 0 && <tr><td colSpan={6} className="px-3 py-4 text-center text-gray-500">Nothing to bill.</td></tr>}
                {(data.fieldJobs ?? []).map((j) => (
                  <tr key={j.id} className="border-t">
                    <td className="px-3 py-2"><Link className="text-blue-600" href={`/after-sales-service/field-service/view/${j.id}`}>{j.jobNumber}</Link></td>
                    <td className="px-3 py-2">{j.customerName}</td>
                    <td className="px-3 py-2">{fmtDate(j.completedAt)}</td>
                    <td className="px-3 py-2 max-w-xs">{j.workPerformed}</td>
                    <td className="px-3 py-2">{fmtMoney(j.totalCost)}</td>
                    <td className="px-3 py-2"><button disabled={!!busy} onClick={() => bill(j.id, () => serviceBilling.fromFieldJob(j.id))} className="px-2 py-1 text-xs rounded bg-blue-600 text-white disabled:opacity-50">Create invoice</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="bg-white border rounded-lg">
            <h2 className="font-semibold px-4 py-3 border-b">Contract instalments ({data.totals.contracts} · {fmtMoney(data.totals.contractValue)})</h2>
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-left text-gray-600"><tr><th className="px-3 py-2">Contract</th><th className="px-3 py-2">Customer</th><th className="px-3 py-2">Billing</th><th className="px-3 py-2">Billed / total</th><th className="px-3 py-2">Next instalment</th><th /></tr></thead>
              <tbody>
                {(data.contracts ?? []).length === 0 && <tr><td colSpan={6} className="px-3 py-4 text-center text-gray-500">Every live contract is billed.</td></tr>}
                {(data.contracts ?? []).map((c) => (
                  <tr key={c.id} className="border-t">
                    <td className="px-3 py-2"><Link className="text-blue-600" href={`/after-sales-service/service-contracts/view/${c.id}`}>{c.contractNumber}</Link></td>
                    <td className="px-3 py-2">{c.customerName}</td>
                    <td className="px-3 py-2 capitalize">{humanise(c.billingFrequency ?? 'upfront')}</td>
                    <td className="px-3 py-2">{fmtMoney(c.amountBilled)} / {fmtMoney(c.totalAmount)}</td>
                    <td className="px-3 py-2">{fmtMoney(c.nextInstalment)}</td>
                    <td className="px-3 py-2"><button disabled={!!busy} onClick={() => bill(c.id, () => serviceBilling.fromContract(c.id))} className="px-2 py-1 text-xs rounded bg-blue-600 text-white disabled:opacity-50">Bill instalment</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
