'use client';

import Link from 'next/link';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useLoader } from '@/components/ui/LiveTabShell';
import { localDay } from '@/lib/local-day';
import { FinancialReportsService } from '@/services/financial-reports.service';
import { Figure, StatementFrame } from '@/components/finance/statements/StatementParts';
import { formatAmount } from '@/components/finance/statements/statement-periods';

function CustomerRevenue() {
  const sp = useSearchParams();
  const party = sp.get('party') ?? '';
  const startDate = sp.get('startDate') ?? undefined;
  const endDate = sp.get('endDate') ?? localDay();
  const { data: d, loading, error, retry } = useLoader(
    () => (party ? FinancialReportsService.getCustomerDocuments(party, { startDate, endDate }) : Promise.reject(new Error('No customer chosen'))),
    [party, startDate, endDate],
  );
  const net = (d?.documents ?? []).reduce((s, x) => s + (x.invoiceType === 'Credit Note' ? -x.subtotal : x.subtotal), 0);
  return (
    <StatementFrame
      title={`Revenue: ${d?.partyName ?? 'Customer'}`}
      subtitle={d ? `${d.periodStart} to ${d.periodEnd}` : 'Posted sales invoices and credit notes'}
      loading={loading}
      error={error}
      onRetry={retry}
      controls={
        <Link href="/reports/finance/revenue-analysis" className="text-sm text-blue-700 hover:underline">
          Back to revenue by customer
        </Link>
      }
    >
      {d && (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <Figure label="Revenue (before tax)" value={formatAmount(net)} />
            <Figure label="Documents" value={(d.documents ?? []).length} />
            <Figure label="Still owed" value={formatAmount((d.documents ?? []).reduce((s, x) => s + (x.invoiceType === 'Credit Note' ? 0 : x.balance), 0))} />
          </div>
          <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead className="bg-gray-100 text-xs uppercase text-gray-600">
                <tr>
                  <th className="px-3 py-2 text-left">Document</th>
                  <th className="px-3 py-2 text-left">Date</th>
                  <th className="px-3 py-2 text-left">Status</th>
                  <th className="px-3 py-2 text-right">Before tax</th>
                  <th className="px-3 py-2 text-right">Tax</th>
                  <th className="px-3 py-2 text-right">Total</th>
                  <th className="px-3 py-2 text-right">Balance</th>
                </tr>
              </thead>
              <tbody>
                {(d.documents ?? []).map((x) => (
                  <tr key={x.id} className="border-t border-gray-100">
                    <td className="px-3 py-1.5">
                      <Link href={`/finance/invoices/view/${x.id}`} className="text-blue-700 hover:underline">
                        {x.invoiceNumber}
                      </Link>
                      {x.invoiceType === 'Credit Note' && <span className="ml-2 rounded bg-orange-100 px-1.5 text-xs text-orange-700">Credit note</span>}
                    </td>
                    <td className="px-3 py-1.5">{x.invoiceDate}</td>
                    <td className="px-3 py-1.5">{x.status}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{formatAmount(x.subtotal)}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{formatAmount(x.tax)}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{formatAmount(x.total)}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{formatAmount(x.balance)}</td>
                  </tr>
                ))}
                {!d.documents.length && (
                  <tr>
                    <td colSpan={7} className="px-3 py-4 text-center text-gray-500">No posted invoices for this customer in the period.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </StatementFrame>
  );
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <CustomerRevenue />
    </Suspense>
  );
}
