'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useLoader } from '@/components/ui/LiveTabShell';
import { exportToCsv } from '@/lib/export';
import { FinancialReportsService } from '@/services/financial-reports.service';
import { Figure, PeriodControls, StatementFrame } from '@/components/finance/statements/StatementParts';
import { formatAmount, formatPercent, resolvePeriod, type PeriodKey } from '@/components/finance/statements/statement-periods';

/** Revenue before tax per customer: posted sales invoices less credit notes, against the previous period. */
export default function RevenueAnalysisReport() {
  const [period, setPeriod] = useState<PeriodKey>('fy-to-date');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const range = useMemo(() => resolvePeriod(period, new Date(), custom), [period, custom]);
  const { data: r, loading, error, retry } = useLoader(
    () => FinancialReportsService.getRevenueByCustomer({ startDate: range.from, endDate: range.to }),
    [range.from, range.to],
  );
  const qs = r ? `startDate=${r.periodStart}&endDate=${r.periodEnd}` : '';
  return (
    <StatementFrame
      title="Revenue by Customer"
      subtitle={r ? `${r.periodStart} to ${r.periodEnd}, compared with ${r.comparePeriod.start} to ${r.comparePeriod.end}` : 'Posted sales invoices less credit notes'}
      loading={loading}
      error={error}
      onRetry={retry}
      controls={
        <>
          <PeriodControls period={period} onPeriod={setPeriod} custom={custom} onCustom={setCustom} />
          <button
            disabled={!r?.customers.length}
            onClick={() => r && exportToCsv(`revenue-by-customer-${r.periodStart}-${r.periodEnd}`, (r.customers ?? []).map(({ partyId, ...c }) => c))}
            className="ml-auto rounded-lg border border-gray-300 px-3 py-1.5 text-sm hover:bg-gray-50 disabled:opacity-50"
          >
            Export CSV
          </button>
        </>
      }
    >
      {r && (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <Figure label="Revenue (before tax)" value={formatAmount(r.totals.revenue)} note={`Previous ${formatAmount(r.totals.previous)}`} />
            <Figure label="Change" value={formatPercent(r.totals.growth)} tone={(r.totals.growth ?? 0) < 0 ? 'text-red-600' : 'text-green-700'} />
            <Figure label="Customers invoiced" value={r.totals.customers} note={`${r.totals.invoices} invoices, ${r.totals.creditNotes} credit notes`} />
            <Figure label="Output tax billed" value={formatAmount(r.totals.tax)} />
          </div>
          <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead className="bg-gray-100 text-xs uppercase text-gray-600">
                <tr>
                  <th className="px-3 py-2 text-left">Customer</th>
                  <th className="px-3 py-2 text-right">Invoices</th>
                  <th className="px-3 py-2 text-right">Revenue</th>
                  <th className="px-3 py-2 text-right">Share</th>
                  <th className="px-3 py-2 text-right">Previous period</th>
                  <th className="px-3 py-2 text-right">Change</th>
                </tr>
              </thead>
              <tbody>
                {(r.customers ?? []).map((c) => (
                  <tr key={c.partyId} className="border-t border-gray-100">
                    <td className="px-3 py-1.5">
                      <Link href={`/reports/finance/revenue-analysis/details?party=${encodeURIComponent(c.partyId)}&${qs}`} className="text-blue-700 hover:underline">
                        {c.partyName}
                      </Link>
                    </td>
                    <td className="px-3 py-1.5 text-right">
                      {c.invoices}
                      {c.creditNotes ? <span className="text-xs text-gray-500"> / {c.creditNotes} CN</span> : null}
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{formatAmount(c.revenue)}</td>
                    <td className="px-3 py-1.5 text-right">{formatPercent(c.share)}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-gray-500">{formatAmount(c.previous)}</td>
                    <td className={`px-3 py-1.5 text-right ${(c.growth ?? 0) < 0 ? 'text-red-600' : 'text-green-700'}`}>{formatPercent(c.growth)}</td>
                  </tr>
                ))}
                {!r.customers.length && (
                  <tr>
                    <td colSpan={6} className="px-3 py-4 text-center text-gray-500">No sales invoice was posted in these periods.</td>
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
