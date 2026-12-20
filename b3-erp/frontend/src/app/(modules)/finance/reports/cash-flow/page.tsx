'use client';

import { useMemo, useState } from 'react';
import { useLoader } from '@/components/ui/LiveTabShell';
import {
  FinancialReportsService,
  type CashFlowActivity,
} from '@/services/financial-reports.service';
import {
  Figure,
  PeriodControls,
  StatementFrame,
} from '@/components/finance/statements/StatementParts';
import {
  formatAmount,
  resolvePeriod,
  type PeriodKey,
} from '@/components/finance/statements/statement-periods';

function ActivityTable({ activity, currency }: { activity: CashFlowActivity; currency: string }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm">
      <table className="w-full">
        <thead className="bg-gray-100 text-xs uppercase text-gray-600">
          <tr>
            <th className="px-4 py-2 text-left">{activity.name}: posted against</th>
            <th className="px-4 py-2 text-right">Inflow</th>
            <th className="px-4 py-2 text-right">Outflow</th>
            <th className="px-4 py-2 text-right">Net</th>
          </tr>
        </thead>
        <tbody>
          {activity.items.length ? (
            activity.items.map((i) => (
              <tr key={i.accountId ?? 'none'} className="border-t border-gray-100 text-sm">
                <td className="px-4 py-1.5">
                  {i.accountCode && (
                    <span className="mr-2 font-mono text-xs text-gray-400">{i.accountCode}</span>
                  )}
                  {i.accountName}
                </td>
                <td className="px-4 py-1.5 text-right tabular-nums text-green-700">
                  {i.inflow ? formatAmount(i.inflow, currency) : ''}
                </td>
                <td className="px-4 py-1.5 text-right tabular-nums text-red-600">
                  {i.outflow ? formatAmount(i.outflow, currency) : ''}
                </td>
                <td className="px-4 py-1.5 text-right tabular-nums">
                  {formatAmount(i.net, currency)}
                </td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={4} className="px-4 py-2 text-sm text-gray-400">
                No cash moved
              </td>
            </tr>
          )}
          <tr className="border-t border-gray-200 bg-gray-50 text-sm font-semibold">
            <td className="px-4 py-2">Net cash from {activity.name.toLowerCase()}</td>
            <td className="px-4 py-2 text-right tabular-nums">
              {formatAmount(activity.inflow, currency)}
            </td>
            <td className="px-4 py-2 text-right tabular-nums">
              {formatAmount(activity.outflow, currency)}
            </td>
            <td
              className={`px-4 py-2 text-right tabular-nums ${activity.net < 0 ? 'text-red-600' : 'text-green-700'}`}
            >
              {formatAmount(activity.net, currency)}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** Cash flow by the direct method: every posting to a cash or bank account, classed by what it was posted against. */
export default function CashFlowStatementPage() {
  const [period, setPeriod] = useState<PeriodKey>('fy-to-date');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const range = useMemo(() => resolvePeriod(period, new Date(), custom), [period, custom]);
  const {
    data: cf,
    loading,
    error,
    retry,
  } = useLoader(
    () => FinancialReportsService.getCashFlow({ startDate: range.from, endDate: range.to }),
    [range.from, range.to]
  );
  const cur = cf?.currency ?? 'INR';

  return (
    <StatementFrame
      title="Cash Flow Statement"
      subtitle={
        cf
          ? `${cf.periodStart} to ${cf.periodEnd}, direct method`
          : 'From postings to cash and bank accounts'
      }
      statement="cash-flow"
      exportRange={{ startDate: cf?.periodStart ?? range.from, endDate: cf?.periodEnd ?? range.to }}
      loading={loading}
      error={error}
      onRetry={retry}
      controls={
        <PeriodControls period={period} onPeriod={setPeriod} custom={custom} onCustom={setCustom} />
      }
    >
      {cf && (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <Figure label="Opening cash and bank" value={formatAmount(cf.openingCash, cur)} />
            <Figure
              label="Operating activities"
              value={formatAmount(cf.activities.operating.net, cur)}
              tone={cf.activities.operating.net < 0 ? 'text-red-600' : 'text-green-700'}
            />
            <Figure
              label="Net change"
              value={formatAmount(cf.netChange, cur)}
              note={`Investing ${formatAmount(cf.activities.investing.net, cur)}, financing ${formatAmount(cf.activities.financing.net, cur)}`}
            />
            <Figure label="Closing cash and bank" value={formatAmount(cf.closingCash, cur)} />
          </div>
          {!cf.cashAccounts.length && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              No cash or bank ledger account was found. Link each bank account to its ledger account
              in Finance, Bank Accounts.
            </div>
          )}
          {!cf.reconciles && cf.cashAccounts.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              Opening cash plus the net change does not equal closing cash: some cash postings have
              no journal behind them.
            </div>
          )}
          <ActivityTable activity={cf.activities.operating} currency={cur} />
          <ActivityTable activity={cf.activities.investing} currency={cur} />
          <ActivityTable activity={cf.activities.financing} currency={cur} />
          {cf.cashAccounts.some((a) => a.opening || a.closing) && (
            <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm">
              <table className="w-full text-sm">
                <thead className="bg-gray-100 text-xs uppercase text-gray-600">
                  <tr>
                    <th className="px-4 py-2 text-left">Cash and bank account</th>
                    <th className="px-4 py-2 text-right">Opening</th>
                    <th className="px-4 py-2 text-right">Closing</th>
                  </tr>
                </thead>
                <tbody>
                  {cf.cashAccounts
                    .filter((a) => a.opening || a.closing)
                    .map((a) => (
                      <tr key={a.accountId} className="border-t border-gray-100">
                        <td className="px-4 py-1.5">
                          <span className="mr-2 font-mono text-xs text-gray-400">
                            {a.accountCode}
                          </span>
                          {a.accountName}
                        </td>
                        <td className="px-4 py-1.5 text-right tabular-nums">
                          {formatAmount(a.opening, cur)}
                        </td>
                        <td className="px-4 py-1.5 text-right tabular-nums">
                          {formatAmount(a.closing, cur)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-xs text-gray-500">
            A journal posted against fixed, intangible or long-term assets is investing; against
            equity or long-term loans, financing; anything else is operating. Transfers between cash
            accounts are left out.
          </p>
        </>
      )}
    </StatementFrame>
  );
}
