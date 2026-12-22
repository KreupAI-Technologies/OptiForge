'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useLoader } from '@/components/ui/LiveTabShell';
import { FinancialReportsService } from '@/services/financial-reports.service';
import { Figure, PeriodControls, StatementFrame } from '@/components/finance/statements/StatementParts';
import { formatAmount, formatPercent, resolvePeriod, type PeriodKey } from '@/components/finance/statements/statement-periods';

/** Income and expense posted per cost centre, against the budget for the same dates. */
export default function CostCenterReport() {
  const [period, setPeriod] = useState<PeriodKey>('fy-to-date');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const range = useMemo(() => resolvePeriod(period, new Date(), custom), [period, custom]);
  const { data: r, loading, error, retry } = useLoader(
    () => FinancialReportsService.getCostCenters({ startDate: range.from, endDate: range.to }),
    [range.from, range.to],
  );
  return (
    <StatementFrame
      title="Cost Centre Report"
      subtitle={r ? `${r.periodStart} to ${r.periodEnd}` : 'Ledger postings by cost centre'}
      loading={loading}
      error={error}
      onRetry={retry}
      controls={<PeriodControls period={period} onPeriod={setPeriod} custom={custom} onCustom={setCustom} />}
    >
      {r && (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <Figure label="Expense" value={formatAmount(r.totals.expense)} />
            <Figure label="Budget for these dates" value={formatAmount(r.totals.budget)} note="Approved budget lines, pro rata" />
            <Figure label="Income" value={formatAmount(r.totals.income)} />
            <Figure
              label="Expense with no cost centre"
              value={formatAmount(r.totals.unassignedExpense)}
              tone={r.totals.unassignedExpense ? 'text-orange-600' : 'text-gray-900'}
            />
          </div>
          <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead className="bg-gray-100 text-xs uppercase text-gray-600">
                <tr>
                  <th className="px-3 py-2 text-left">Cost centre</th>
                  <th className="px-3 py-2 text-left">Manager</th>
                  <th className="px-3 py-2 text-right">Budget</th>
                  <th className="px-3 py-2 text-right">Expense</th>
                  <th className="px-3 py-2 text-right">Used</th>
                  <th className="px-3 py-2 text-right">Remaining</th>
                  <th className="px-3 py-2 text-right">Income</th>
                </tr>
              </thead>
              <tbody>
                {(r.costCenters ?? []).map((c) => (
                  <tr key={c.code} className="border-t border-gray-100">
                    <td className="px-3 py-1.5">
                      <Link href={`/reports/finance/cost-center/details?code=${encodeURIComponent(c.code)}`} className="text-blue-700 hover:underline">
                        {c.code !== r.noCostCenter && <span className="mr-1 font-mono text-xs text-gray-400">{c.code}</span>}
                        {c.name}
                      </Link>
                    </td>
                    <td className="px-3 py-1.5 text-gray-600">{c.manager ?? ''}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{c.budget ? formatAmount(c.budget) : '—'}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{formatAmount(c.expense)}</td>
                    <td className={`px-3 py-1.5 text-right ${(c.utilization ?? 0) > 100 ? 'font-semibold text-red-600' : ''}`}>{formatPercent(c.utilization)}</td>
                    <td className={`px-3 py-1.5 text-right tabular-nums ${c.variance < 0 ? 'text-red-600' : ''}`}>{c.budget ? formatAmount(c.variance) : '—'}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{c.income ? formatAmount(c.income) : ''}</td>
                  </tr>
                ))}
                {!r.costCenters.length && (
                  <tr>
                    <td colSpan={7} className="px-3 py-4 text-center text-gray-500">No cost centres are set up and nothing was posted.</td>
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
