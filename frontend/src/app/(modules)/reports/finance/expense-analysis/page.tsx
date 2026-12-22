'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useLoader } from '@/components/ui/LiveTabShell';
import { exportToCsv } from '@/lib/export';
import { FinancialReportsService } from '@/services/financial-reports.service';
import { Figure, StatementFrame } from '@/components/finance/statements/StatementParts';
import { formatAmount, formatPercent } from '@/components/finance/statements/statement-periods';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const label = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(2, 4)}`;

/** Expense per account per month from the posted ledger. */
export default function ExpenseAnalysisReport() {
  const [months, setMonths] = useState(12);
  const { data: t, loading, error, retry } = useLoader(() => FinancialReportsService.getMonthlyTrend({ type: 'Expense', months }), [months]);
  return (
    <StatementFrame
      title="Expense Analysis"
      subtitle={t ? `Expense accounts by month, ${t.periodStart} to ${t.periodEnd}` : 'Expense accounts by month'}
      loading={loading}
      error={error}
      onRetry={retry}
      controls={
        <>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-gray-500">Months</span>
            <select value={months} onChange={(e) => setMonths(Number(e.target.value))} className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm">
              {[3, 6, 12, 24].map((m) => (
                <option key={m} value={m}>
                  Last {m}
                </option>
              ))}
            </select>
          </label>
          <button
            disabled={!t?.lines.length}
            onClick={() =>
              t &&
              exportToCsv(
                `expense-analysis-${t.periodEnd}`,
                (t.lines ?? []).map((l) => ({ Code: l.accountCode, Account: l.accountName, ...Object.fromEntries((t.months ?? []).map((m, i) => [m, l.values[i]])), Total: l.total })),
              )
            }
            className="ml-auto rounded-lg border border-gray-300 px-3 py-1.5 text-sm hover:bg-gray-50 disabled:opacity-50"
          >
            Export CSV
          </button>
        </>
      }
    >
      {t && (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <Figure label={`Expenses, last ${(t.months ?? []).length} months`} value={formatAmount(t.total)} />
            <Figure label={`This month (${label(t.months[(t.months ?? []).length - 1])})`} value={formatAmount(t.totals[(t.totals ?? []).length - 1] ?? 0)} note={`Against last month: ${formatPercent(t.lastMonthChange)}`} />
            <Figure label="Accounts with spend" value={(t.lines ?? []).length} />
          </div>
          <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead className="bg-gray-100 text-xs uppercase text-gray-600">
                <tr>
                  <th className="sticky left-0 bg-gray-100 px-3 py-2 text-left">Account</th>
                  {(t.months ?? []).map((m) => (
                    <th key={m} className="px-3 py-2 text-right whitespace-nowrap">{label(m)}</th>
                  ))}
                  <th className="px-3 py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {(t.lines ?? []).map((l) => (
                  <tr key={l.accountId} className="border-t border-gray-100">
                    <td className="sticky left-0 bg-white px-3 py-1.5 whitespace-nowrap">
                      <Link href={`/reports/finance/expense-analysis/details?code=${encodeURIComponent(l.accountCode)}`} className="text-blue-700 hover:underline">
                        <span className="mr-1 font-mono text-xs text-gray-400">{l.accountCode}</span>
                        {l.accountName}
                      </Link>
                    </td>
                    {(l.values ?? []).map((v, i) => (
                      <td key={i} className="px-3 py-1.5 text-right tabular-nums">{v ? formatAmount(v) : ''}</td>
                    ))}
                    <td className="px-3 py-1.5 text-right font-medium tabular-nums">{formatAmount(l.total)}</td>
                  </tr>
                ))}
                {(t.lines ?? []).length > 0 && (
                  <tr className="border-t-2 border-gray-300 bg-blue-50 font-semibold">
                    <td className="sticky left-0 bg-blue-50 px-3 py-2">Total</td>
                    {(t.totals ?? []).map((v, i) => (
                      <td key={i} className="px-3 py-2 text-right tabular-nums">{formatAmount(v)}</td>
                    ))}
                    <td className="px-3 py-2 text-right tabular-nums">{formatAmount(t.total)}</td>
                  </tr>
                )}
                {!t.lines.length && (
                  <tr>
                    <td colSpan={(t.months ?? []).length + 2} className="px-3 py-4 text-center text-gray-500">No expense was posted in these months.</td>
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
