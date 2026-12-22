'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Search } from 'lucide-react';
import { useLoader } from '@/components/ui/LiveTabShell';
import { FinancialReportsService, type TrialBalanceRow } from '@/services/financial-reports.service';
import { Figure, PeriodControls, StatementFrame } from '@/components/finance/statements/StatementParts';
import { formatAmount, resolvePeriod, type PeriodKey } from '@/components/finance/statements/statement-periods';

const TYPES = ['Asset', 'Liability', 'Equity', 'Income', 'Expense'] as const;
const amt = (n: number, cur: string) => (n ? formatAmount(n, cur) : '');

/** Trial balance from the posted ledger: opening, the period's debits and credits, and closing, per account. */
export default function TrialBalanceReportPage() {
  const [period, setPeriod] = useState<PeriodKey>('fy-to-date');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const [search, setSearch] = useState('');
  const [type, setType] = useState('all');
  const [showZero, setShowZero] = useState(false);
  const range = useMemo(() => resolvePeriod(period, new Date(), custom), [period, custom]);
  const { data: tb, loading, error, retry } = useLoader(
    () => FinancialReportsService.getTrialBalance({ startDate: range.from, endDate: range.to, includeZeroBalances: showZero }),
    [range.from, range.to, showZero],
  );
  const cur = tb?.currency ?? 'INR';
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (tb?.data ?? []).filter(
      (r) =>
        (type === 'all' || r.accountType === type) &&
        (!q || (r.accountCode ?? '').toLowerCase().includes(q) || (r.accountName ?? '').toLowerCase().includes(q)),
    );
  }, [tb, search, type]);
  const filtered = rows.length !== (tb?.data.length ?? 0);

  return (
    <StatementFrame
      title="Trial Balance"
      subtitle={tb ? `${tb.startDate} to ${tb.asOfDate}` : 'From the posted general ledger'}
      statement="trial-balance"
      exportRange={{ startDate: tb?.startDate ?? range.from, endDate: tb?.asOfDate ?? range.to }}
      loading={loading}
      error={error}
      onRetry={retry}
      controls={
        <>
          <PeriodControls period={period} onPeriod={setPeriod} custom={custom} onCustom={setCustom} />
          <label className="text-sm">
            <span className="mb-1 block text-xs text-gray-500">Account type</span>
            <select value={type} onChange={(e) => setType(e.target.value)} className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm">
              <option value="all">All</option>
              {TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label className="relative text-sm">
            <span className="mb-1 block text-xs text-gray-500">Search</span>
            <Search className="absolute bottom-2 left-2 h-4 w-4 text-gray-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Code or name"
              className="rounded-lg border border-gray-300 py-1.5 pl-8 pr-3 text-sm"
            />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={showZero} onChange={(e) => setShowZero(e.target.checked)} /> Include accounts with no balance
          </label>
        </>
      }
    >
      {tb && (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <Figure label="Accounts" value={(tb.data ?? []).length} />
            <Figure label="Closing debits" value={formatAmount(tb.totals.closingDebit, cur)} />
            <Figure label="Closing credits" value={formatAmount(tb.totals.closingCredit, cur)} />
            <Figure
              label="Balance check"
              value={
                tb.isBalanced ? (
                  <span className="inline-flex items-center gap-1 text-green-700"><CheckCircle2 className="h-6 w-6" /> Balanced</span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-red-600"><AlertTriangle className="h-6 w-6" /> Off</span>
                )
              }
              note={tb.isBalanced ? 'Debits = credits' : `Difference ${formatAmount(tb.difference, cur)}`}
            />
          </div>
          <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead className="bg-gray-100 text-xs uppercase text-gray-600">
                <tr>
                  <th className="px-3 py-2 text-left" rowSpan={2}>Account</th>
                  <th className="px-3 py-1 text-center" colSpan={2}>Opening</th>
                  <th className="px-3 py-1 text-center" colSpan={2}>This period</th>
                  <th className="px-3 py-1 text-center" colSpan={2}>Closing</th>
                </tr>
                <tr>
                  {['Debit', 'Credit', 'Debit', 'Credit', 'Debit', 'Credit'].map((h, i) => (
                    <th key={i} className="px-3 py-1 text-right">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r: TrialBalanceRow) => (
                  <tr key={r.accountId} className="border-t border-gray-100">
                    <td className="px-3 py-1.5">
                      <span className="mr-2 font-mono text-xs text-gray-400">{r.accountCode}</span>
                      <Link href={`/reports/finance/trial-balance/ledger?code=${encodeURIComponent(r.accountCode)}`} className="text-blue-700 hover:underline">{r.accountName}</Link>
                      <span className="ml-2 text-xs text-gray-400">{r.accountType}</span>
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{amt(r.openingDebit, cur)}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{amt(r.openingCredit, cur)}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{amt(r.periodDebit, cur)}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{amt(r.periodCredit, cur)}</td>
                    <td className="px-3 py-1.5 text-right font-medium tabular-nums">{amt(r.closingDebit, cur)}</td>
                    <td className="px-3 py-1.5 text-right font-medium tabular-nums">{amt(r.closingCredit, cur)}</td>
                  </tr>
                ))}
                {!rows.length && (
                  <tr>
                    <td colSpan={7} className="px-3 py-4 text-center text-gray-500">
                      {(tb.data ?? []).length ? 'No account matches the filter.' : 'Nothing has been posted in this period.'}
                    </td>
                  </tr>
                )}
                {!filtered && rows.length > 0 && (
                  <tr className="border-t-2 border-gray-300 bg-blue-50 font-bold">
                    <td className="px-3 py-2">Total</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatAmount(tb.totals.openingDebit, cur)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatAmount(tb.totals.openingCredit, cur)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatAmount(tb.totals.periodDebit, cur)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatAmount(tb.totals.periodCredit, cur)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatAmount(tb.totals.closingDebit, cur)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatAmount(tb.totals.closingCredit, cur)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {filtered && <p className="text-xs text-gray-500">Totals are hidden while a filter is on; clear it to see them.</p>}
        </>
      )}
    </StatementFrame>
  );
}
