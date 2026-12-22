'use client';

import { percentText } from '@/lib/date-text';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { useLoader } from '@/components/ui/LiveTabShell';
import { exportToCsv } from '@/lib/export';
import { localDay } from '@/lib/local-day';
import {
  FinancialReportsService,
  type BalanceSheet,
  type CashFlowActivity,
  type ProfitLoss,
} from '@/services/financial-reports.service';
import { Figure, PeriodControls, SectionRows, StatementFrame, StatementTable } from './StatementParts';
import { formatAmount, resolvePeriod, type PeriodKey } from './statement-periods';

/**
 * Drill-down views over the ledger statements: sections of the profit and
 * loss or balance sheet, one cash flow activity, and the ledger lines of an
 * account.
 */

export function ProfitLossSectionView(props: {
  title: string;
  description: string;
  sections: (keyof ProfitLoss['sections'])[];
}) {
  const [period, setPeriod] = useState<PeriodKey>('fy-to-date');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const range = useMemo(() => resolvePeriod(period, new Date(), custom), [period, custom]);
  const { data: pl, loading, error, retry } = useLoader(
    () => FinancialReportsService.getProfitLoss({ startDate: range.from, endDate: range.to }),
    [range.from, range.to],
  );
  const cur = pl?.currency ?? 'INR';
  const chosen = pl ? (props.sections ?? []).map((k) => pl.sections[k]) : [];
  const total = chosen.reduce((s, x) => s + (Number(x.total) || 0), 0);
  const previous = chosen.reduce((s, x) => s + (Number(x.previousTotal) || 0), 0);
  const revenue = pl?.sections.revenue.total ?? 0;
  return (
    <StatementFrame
      title={props.title}
      subtitle={pl ? `${props.description}: ${pl.periodStart} to ${pl.periodEnd}` : props.description}
      statement="profit-loss"
      exportRange={{ startDate: pl?.periodStart ?? range.from, endDate: pl?.periodEnd ?? range.to }}
      loading={loading}
      error={error}
      onRetry={retry}
      controls={<PeriodControls period={period} onPeriod={setPeriod} custom={custom} onCustom={setCustom} />}
    >
      {pl && (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <Figure label="This period" value={formatAmount(total, cur)} note={`${pl.periodStart} to ${pl.periodEnd}`} />
            <Figure label="Previous period" value={formatAmount(previous, cur)} note={`${pl.comparePeriod.start} to ${pl.comparePeriod.end}`} />
            <Figure
              label="Share of revenue"
              value={revenue ? `${percentText(total, revenue, 1)}%` : '—'}
              note={`Revenue ${formatAmount(revenue, cur)}`}
            />
          </div>
          <StatementTable heads={['This period', 'Previous period']} compare>
            {chosen.map((s) => (
              <SectionRows key={s.key} section={s} currency={cur} compare />
            ))}
          </StatementTable>
          <p className="text-xs text-gray-500">
            Full statement:{' '}
            <Link href="/finance/reports/profit-loss" className="text-blue-700 hover:underline">
              Profit & Loss
            </Link>
            .
          </p>
        </>
      )}
    </StatementFrame>
  );
}

export function BalanceSheetSectionView(props: {
  title: string;
  description: string;
  sections: (keyof BalanceSheet['sections'])[];
}) {
  const [asOf, setAsOf] = useState(() => localDay());
  const { data: bs, loading, error, retry } = useLoader(
    () => FinancialReportsService.getBalanceSheet({ asOfDate: asOf || localDay() }),
    [asOf],
  );
  const cur = bs?.currency ?? 'INR';
  const chosen = bs ? (props.sections ?? []).map((k) => bs.sections[k]) : [];
  const total = chosen.reduce((s, x) => s + (Number(x.total) || 0), 0);
  const previous = chosen.reduce((s, x) => s + (Number(x.previousTotal) || 0), 0);
  return (
    <StatementFrame
      title={props.title}
      subtitle={bs ? `${props.description} as at ${bs.asOfDate}, compared with ${bs.compareAsOfDate}` : props.description}
      statement="balance-sheet"
      exportRange={{ endDate: bs?.asOfDate ?? asOf }}
      loading={loading}
      error={error}
      onRetry={retry}
      controls={
        <label className="text-sm">
          <span className="mb-1 block text-xs text-gray-500">As at</span>
          <input type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm" />
        </label>
      }
    >
      {bs && (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <Figure label={`Total at ${bs.asOfDate}`} value={formatAmount(total, cur)} />
            <Figure label={`Total at ${bs.compareAsOfDate}`} value={formatAmount(previous, cur)} />
            <Figure label="Accounts" value={chosen.reduce((s, x) => s + (x.items ?? []).length, 0)} />
          </div>
          <StatementTable heads={[bs.asOfDate, bs.compareAsOfDate]} compare>
            {chosen.map((s) => (
              <SectionRows key={s.key} section={s} currency={cur} compare />
            ))}
          </StatementTable>
          <p className="text-xs text-gray-500">
            Full statement:{' '}
            <Link href="/finance/reports/balance-sheet" className="text-blue-700 hover:underline">
              Balance Sheet
            </Link>
            .
          </p>
        </>
      )}
    </StatementFrame>
  );
}

export function ActivityTable({ activity, currency }: { activity: CashFlowActivity; currency: string }) {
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
          {(activity.items ?? []).length ? (
            (activity.items ?? []).map((i) => (
              <tr key={i.accountId ?? 'none'} className="border-t border-gray-100 text-sm">
                <td className="px-4 py-1.5">
                  {i.accountCode && <span className="mr-2 font-mono text-xs text-gray-400">{i.accountCode}</span>}
                  {i.accountName}
                </td>
                <td className="px-4 py-1.5 text-right tabular-nums text-green-700">{i.inflow ? formatAmount(i.inflow, currency) : ''}</td>
                <td className="px-4 py-1.5 text-right tabular-nums text-red-600">{i.outflow ? formatAmount(i.outflow, currency) : ''}</td>
                <td className="px-4 py-1.5 text-right tabular-nums">{formatAmount(i.net, currency)}</td>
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
            <td className="px-4 py-2">Net cash from {(activity.name ?? '').toLowerCase()}</td>
            <td className="px-4 py-2 text-right tabular-nums">{formatAmount(activity.inflow, currency)}</td>
            <td className="px-4 py-2 text-right tabular-nums">{formatAmount(activity.outflow, currency)}</td>
            <td className={`px-4 py-2 text-right tabular-nums ${activity.net < 0 ? 'text-red-600' : 'text-green-700'}`}>
              {formatAmount(activity.net, currency)}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function CashActivityView({ activity, title }: { activity: CashFlowActivity['key']; title: string }) {
  const [period, setPeriod] = useState<PeriodKey>('fy-to-date');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const range = useMemo(() => resolvePeriod(period, new Date(), custom), [period, custom]);
  const { data: cf, loading, error, retry } = useLoader(
    () => FinancialReportsService.getCashFlow({ startDate: range.from, endDate: range.to }),
    [range.from, range.to],
  );
  const cur = cf?.currency ?? 'INR';
  const a = cf?.activities[activity];
  return (
    <StatementFrame
      title={title}
      subtitle={cf ? `${cf.periodStart} to ${cf.periodEnd}, direct method` : 'From postings to cash and bank accounts'}
      statement="cash-flow"
      exportRange={{ startDate: cf?.periodStart ?? range.from, endDate: cf?.periodEnd ?? range.to }}
      loading={loading}
      error={error}
      onRetry={retry}
      controls={<PeriodControls period={period} onPeriod={setPeriod} custom={custom} onCustom={setCustom} />}
    >
      {a && (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <Figure label="Cash in" value={formatAmount(a.inflow, cur)} tone="text-green-700" />
            <Figure label="Cash out" value={formatAmount(a.outflow, cur)} tone="text-red-600" />
            <Figure label="Net" value={formatAmount(a.net, cur)} tone={a.net < 0 ? 'text-red-600' : 'text-green-700'} />
          </div>
          <ActivityTable activity={a} currency={cur} />
          <p className="text-xs text-gray-500">
            Full statement:{' '}
            <Link href="/finance/reports/cash-flow" className="text-blue-700 hover:underline">
              Cash Flow
            </Link>
            .
          </p>
        </>
      )}
    </StatementFrame>
  );
}

/** Ledger lines of one account (or every account) with running balances; each line links to its journal. */
export function LedgerView({
  title,
  initialAccountCode,
  costCenter,
  initialPeriod,
}: {
  title: string;
  initialAccountCode?: string;
  /** Only lines posted to this cost centre code. */
  costCenter?: string;
  initialPeriod?: PeriodKey;
}) {
  const [period, setPeriod] = useState<PeriodKey>(initialPeriod ?? 'this-month');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const range = useMemo(() => resolvePeriod(period, new Date(), custom), [period, custom]);
  const accounts = useLoader(() => FinancialReportsService.getTrialBalance({ endDate: localDay(), includeZeroBalances: true }), []);
  const [picked, setPicked] = useState<string | null>(null);
  const fromCode = initialAccountCode
    ? accounts.data?.data.find((a) => a.accountCode === initialAccountCode)?.accountId ?? ''
    : '';
  const accountId = picked ?? fromCode;
  const waiting = !!initialAccountCode && picked === null && accounts.loading;
  const { data: gl, loading, error, retry } = useLoader(
    () =>
      waiting
        ? Promise.resolve(null)
        : FinancialReportsService.getGeneralLedger({ accountId: accountId || undefined, costCenter, startDate: range.from, endDate: range.to }),
    [waiting, accountId, costCenter, range.from, range.to],
  );
  const cur = gl?.currency ?? 'INR';
  const one = accountId && gl ? (gl.accounts ?? []).find((a) => a.accountId === accountId) : null;
  const signed = (n: number) => `${formatAmount(Math.abs(n), cur)} ${n < 0 ? 'Cr' : 'Dr'}`;
  return (
    <StatementFrame
      title={title}
      subtitle={gl ? `${gl.periodStart} to ${gl.periodEnd}` : 'Posted ledger lines'}
      loading={loading || waiting}
      error={error}
      onRetry={retry}
      controls={
        <>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-gray-500">Account</span>
            <select value={accountId} onChange={(e) => setPicked(e.target.value)} className="max-w-xs rounded-lg border border-gray-300 px-3 py-1.5 text-sm">
              <option value="">All accounts</option>
              {(accounts.data?.data ?? []).map((a) => (
                <option key={a.accountId} value={a.accountId}>
                  {a.accountCode} {a.accountName}
                </option>
              ))}
            </select>
          </label>
          <PeriodControls period={period} onPeriod={setPeriod} custom={custom} onCustom={setCustom} />
          <button
            onClick={() =>
              gl &&
              exportToCsv(
                `ledger-${gl.periodStart}-${gl.periodEnd}`,
                (gl.entries ?? []).map((e) => ({
                  Date: e.date,
                  Account: `${e.accountCode} ${e.accountName}`,
                  Reference: e.referenceNumber ?? e.transactionNumber,
                  Type: e.referenceType ?? e.transactionType,
                  Description: e.description,
                  Party: e.partyName ?? '',
                  Debit: e.debit,
                  Credit: e.credit,
                  Balance: e.runningBalance,
                })),
              )
            }
            disabled={!gl?.entries.length}
            className="ml-auto inline-flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm hover:bg-gray-50 disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> Lines CSV
          </button>
        </>
      }
    >
      {gl && (
        <>
          {one ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
              <Figure label="Opening balance" value={signed(one.openingBalance)} />
              <Figure label="Debits" value={formatAmount(one.totalDebit, cur)} />
              <Figure label="Credits" value={formatAmount(one.totalCredit, cur)} />
              <Figure label="Closing balance" value={signed(one.closingBalance)} />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <Figure label="Accounts with postings" value={(gl.accounts ?? []).length} />
              <Figure label="Debits" value={formatAmount((gl.entries ?? []).reduce((s, e) => s + (Number(e.debit) || 0), 0), cur)} />
              <Figure label="Credits" value={formatAmount((gl.entries ?? []).reduce((s, e) => s + (Number(e.credit) || 0), 0), cur)} />
            </div>
          )}
          {gl.truncated && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              Only the first {(gl.entries ?? []).length} lines are shown. Pick one account or a shorter period.
            </div>
          )}
          <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead className="bg-gray-100 text-xs uppercase text-gray-600">
                <tr>
                  <th className="px-3 py-2 text-left">Date</th>
                  {!one && <th className="px-3 py-2 text-left">Account</th>}
                  <th className="px-3 py-2 text-left">Reference</th>
                  <th className="px-3 py-2 text-left">Description</th>
                  <th className="px-3 py-2 text-right">Debit</th>
                  <th className="px-3 py-2 text-right">Credit</th>
                  <th className="px-3 py-2 text-right">Balance</th>
                </tr>
              </thead>
              <tbody>
                {(gl.entries ?? []).map((e) => (
                  <tr key={e.id} className="border-t border-gray-100">
                    <td className="whitespace-nowrap px-3 py-1.5">{e.date}</td>
                    {!one && (
                      <td className="px-3 py-1.5">
                        <span className="mr-1 font-mono text-xs text-gray-400">{e.accountCode}</span>
                        {e.accountName}
                      </td>
                    )}
                    <td className="px-3 py-1.5">
                      {e.journalEntryId ? (
                        <Link href={`/finance/accounting/view/${e.journalEntryId}`} className="text-blue-700 hover:underline">
                          {e.referenceNumber ?? e.transactionNumber}
                        </Link>
                      ) : (
                        e.referenceNumber ?? e.transactionNumber
                      )}
                      <div className="text-xs text-gray-400">{e.referenceType ?? e.transactionType}</div>
                    </td>
                    <td className="px-3 py-1.5">
                      {e.description}
                      {e.partyName && <div className="text-xs text-gray-400">{e.partyName}</div>}
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{e.debit ? formatAmount(e.debit, cur) : ''}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{e.credit ? formatAmount(e.credit, cur) : ''}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{signed(e.runningBalance)}</td>
                  </tr>
                ))}
                {!gl.entries.length && (
                  <tr>
                    <td colSpan={7} className="px-3 py-4 text-center text-gray-500">
                      Nothing was posted in this period.
                    </td>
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
