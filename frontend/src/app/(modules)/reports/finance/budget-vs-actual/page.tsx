'use client';

import { DataGrid } from '@/components/data-grid';
import Link from 'next/link';
import { useState } from 'react';
import { useLoader } from '@/components/ui/LiveTabShell';
import { FinanceService } from '@/services/finance.service';
import { FinancialReportsService } from '@/services/financial-reports.service';
import { Figure, StatementFrame } from '@/components/finance/statements/StatementParts';
import { formatAmount, formatPercent } from '@/components/finance/statements/statement-periods';

/** A budget's lines against what the ledger shows on the same accounts over the budget's dates. */
export default function BudgetVsActualReport() {
  const budgets = useLoader(() => FinanceService.getBudgets(), []);
  const [picked, setPicked] = useState('');
  const list = (budgets.data ?? []) as any[];
  const budgetId = picked || list[0]?.id || '';
  const { data: v, loading, error, retry } = useLoader(
    () => (budgetId ? FinancialReportsService.getBudgetVariance(budgetId) : Promise.resolve(null)),
    [budgetId],
  );
  return (
    <StatementFrame
      title="Budget vs Actual"
      subtitle={v ? `${v.budget.name} (${v.budget.status}), ${v.periodStart} to ${v.periodEnd}` : 'Budget lines against ledger actuals'}
      loading={budgets.loading || loading}
      error={budgets.error ?? error}
      onRetry={budgets.error ? budgets.retry : retry}
      controls={
        <label className="text-sm">
          <span className="mb-1 block text-xs text-gray-500">Budget</span>
          <select value={budgetId} onChange={(e) => setPicked(e.target.value)} className="h-8 max-w-md rounded border border-gray-300 px-2 text-sm">
            {list.map((b) => (
              <option key={b.id} value={b.id}>
                {b.budgetCode} {b.budgetName} ({b.status})
              </option>
            ))}
          </select>
        </label>
      }
    >
      {!list.length && (
        <div className="rounded-lg bg-white p-3 text-center text-sm text-gray-500">
          No budgets yet. <Link href="/finance/budgeting" className="text-blue-700 hover:underline">Create one in Budgeting</Link>.
        </div>
      )}
      {v && (
        <>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-4">
            <Figure label="Budgeted" value={formatAmount(v.totals.budgeted)} />
            <Figure label="Actual" value={formatAmount(v.totals.actual)} />
            <Figure label="Remaining" value={formatAmount(v.totals.variance)} tone={v.totals.variance < 0 ? 'text-red-600' : 'text-green-700'} />
            <Figure label="Used" value={formatPercent(v.totals.utilization)} />
          </div>
          <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
            <DataGrid>
              <thead className="text-gray-600">
                <tr>
                  <th>Account</th>
                  <th className="text-right">Budget</th>
                  <th className="text-right">Actual</th>
                  <th className="text-right">Variance</th>
                  <th className="text-right">Used</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {(v.data ?? []).map((r) => (
                  <tr key={r.accountId} className="border-t">
                    <td>
                      <Link href={`/reports/finance/budget-vs-actual/variance?code=${encodeURIComponent(r.accountCode)}`} className="text-blue-700 hover:underline">
                        <span className="mr-1 font-mono text-xs text-gray-400">{r.accountCode}</span>
                        {r.accountName}
                      </Link>
                    </td>
                    <td className="text-right tabular-nums">{formatAmount(r.budgeted)}</td>
                    <td className="text-right tabular-nums">{formatAmount(r.actual)}</td>
                    <td className="text-right tabular-nums">{formatAmount(r.variance)}</td>
                    <td className="text-right">{formatPercent(r.utilization)}</td>
                    <td>
                      <span className={`rounded px-1.5 py-0.5 text-xs ${r.favourable ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                        {r.favourable ? 'Favourable' : 'Adverse'}
                      </span>
                    </td>
                  </tr>
                ))}
                {!v.data.length && (
                  <tr>
                    <td colSpan={6} className="text-center text-gray-500">This budget has no lines.</td>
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
