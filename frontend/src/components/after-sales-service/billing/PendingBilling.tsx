'use client';

import { DataGrid } from '@/components/data-grid';
import { Button, buttonVariants } from '@/components/ui/button';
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
    <div className="space-y-2">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">To Bill</h1>
          <p className="text-sm text-gray-500">Completed billable visits and contract instalments without an invoice</p>
        </div>
        <Link href="/after-sales-service/billing" className={buttonVariants({ variant: 'outline' })}>All invoices</Link>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {!data ? (
        <p className="text-gray-500">Loading…</p>
      ) : (
        <>
          <div className="bg-white border rounded-lg">
            <h2 className="font-semibold px-4 py-3 border-b">Field visits ({data.totals.jobs} · {fmtMoney(data.totals.jobValue)})</h2>
            <DataGrid>
              <thead className="text-gray-600"><tr><th>Job</th><th>Customer</th><th>Completed</th><th>Work</th><th>Cost</th><th /></tr></thead>
              <tbody>
                {(data.fieldJobs ?? []).length === 0 && <tr><td colSpan={6} className="text-center text-gray-500">Nothing to bill.</td></tr>}
                {(data.fieldJobs ?? []).map((j) => (
                  <tr key={j.id} className="border-t">
                    <td><Link className="text-blue-600" href={`/after-sales-service/field-service/view/${j.id}`}>{j.jobNumber}</Link></td>
                    <td>{j.customerName}</td>
                    <td>{fmtDate(j.completedAt)}</td>
                    <td className="max-w-xs">{j.workPerformed}</td>
                    <td>{fmtMoney(j.totalCost)}</td>
                    <td><Button size="sm" disabled={!!busy} onClick={() => bill(j.id, () => serviceBilling.fromFieldJob(j.id))}>Create invoice</Button></td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>
          <div className="bg-white border rounded-lg">
            <h2 className="font-semibold px-4 py-3 border-b">Contract instalments ({data.totals.contracts} · {fmtMoney(data.totals.contractValue)})</h2>
            <DataGrid>
              <thead className="text-gray-600"><tr><th>Contract</th><th>Customer</th><th>Billing</th><th>Billed / total</th><th>Next instalment</th><th /></tr></thead>
              <tbody>
                {(data.contracts ?? []).length === 0 && <tr><td colSpan={6} className="text-center text-gray-500">Every live contract is billed.</td></tr>}
                {(data.contracts ?? []).map((c) => (
                  <tr key={c.id} className="border-t">
                    <td><Link className="text-blue-600" href={`/after-sales-service/service-contracts/view/${c.id}`}>{c.contractNumber}</Link></td>
                    <td>{c.customerName}</td>
                    <td className="capitalize">{humanise(c.billingFrequency ?? 'upfront')}</td>
                    <td>{fmtMoney(c.amountBilled)} / {fmtMoney(c.totalAmount)}</td>
                    <td>{fmtMoney(c.nextInstalment)}</td>
                    <td><Button size="sm" disabled={!!busy} onClick={() => bill(c.id, () => serviceBilling.fromContract(c.id))}>Bill instalment</Button></td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>
        </>
      )}
    </div>
  );
}
