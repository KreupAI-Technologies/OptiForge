'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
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
          <Button
            variant="outline"
            size="sm"
            disabled={!r?.customers.length}
            onClick={() => r && exportToCsv(`revenue-by-customer-${r.periodStart}-${r.periodEnd}`, (r.customers ?? []).map(({ partyId, ...c }) => c))}
            className="ml-auto"
          >
            Export CSV
          </Button>
        </>
      }
    >
      {r && (
        <>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-4">
            <Figure label="Revenue (before tax)" value={formatAmount(r.totals.revenue)} note={`Previous ${formatAmount(r.totals.previous)}`} />
            <Figure label="Change" value={formatPercent(r.totals.growth)} tone={(r.totals.growth ?? 0) < 0 ? 'text-red-600' : 'text-green-700'} />
            <Figure label="Customers invoiced" value={r.totals.customers} note={`${r.totals.invoices} invoices, ${r.totals.creditNotes} credit notes`} />
            <Figure label="Output tax billed" value={formatAmount(r.totals.tax)} />
          </div>
          <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
            <DataGrid>
              <thead className="text-gray-600">
                <tr>
                  <th>Customer</th>
                  <th className="text-right">Invoices</th>
                  <th className="text-right">Revenue</th>
                  <th className="text-right">Share</th>
                  <th className="text-right">Previous period</th>
                  <th className="text-right">Change</th>
                </tr>
              </thead>
              <tbody>
                {(r.customers ?? []).map((c) => (
                  <tr key={c.partyId} className="border-t">
                    <td>
                      <Link href={`/reports/finance/revenue-analysis/details?party=${encodeURIComponent(c.partyId)}&${qs}`} className="text-blue-700 hover:underline">
                        {c.partyName}
                      </Link>
                    </td>
                    <td className="text-right">
                      {c.invoices}
                      {c.creditNotes ? <span className="text-xs text-gray-500"> / {c.creditNotes} CN</span> : null}
                    </td>
                    <td className="text-right tabular-nums">{formatAmount(c.revenue)}</td>
                    <td className="text-right">{formatPercent(c.share)}</td>
                    <td className="text-right tabular-nums text-gray-500">{formatAmount(c.previous)}</td>
                    <td className={`px-3 py-1.5 text-right ${(c.growth ?? 0) < 0 ? 'text-red-600' : 'text-green-700'}`}>{formatPercent(c.growth)}</td>
                  </tr>
                ))}
                {!r.customers.length && (
                  <tr>
                    <td colSpan={6} className="text-center text-gray-500">No sales invoice was posted in these periods.</td>
                  </tr>
                )}
              </tbody>
            </DataGrid>
          </div>
        </>
      )}
    </StatementFrame>
  );
}
