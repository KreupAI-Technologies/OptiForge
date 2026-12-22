'use client';

import { percentOf } from '@/lib/date-text';
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Download } from 'lucide-react';
import { ClickableKPICard } from '@/components/reports/ClickableKPICard';
import { ClickableTableRow } from '@/components/reports/ClickableTableRow';
import { fetchReportDataset } from '@/services/reports-management.service';
import { exportReport } from '@/lib/report-export';

/**
 * Bank reconciliation position per bank account, from the live dataset
 * `accounts.reconciliation`: book balance of the account's ledger account,
 * the last imported statement balance, and the proof over everything not yet
 * reconciled (unreconciled book lines = deposits in transit / outstanding
 * payments; unmatched statement lines = items not yet in the books).
 */

interface UnmatchedLine {
  id: string;
  side: 'Bank' | 'Book';
  date: string;
  description: string;
  reference: string;
  amount: number;
  type: string;
}

interface AccountPosition {
  id: string;
  name: string;
  bank: string;
  linkedToLedger: boolean;
  lastReconciled: string;
  lastStatus: string | null;
  statementLines: number;
  bookBalance: number;
  bankBalance: number | null;
  depositsInTransit: number;
  outstandingPayments: number;
  unrecordedCredits: number;
  unrecordedDebits: number;
  adjustedBookBalance: number;
  adjustedBankBalance: number | null;
  difference: number | null;
  reconciledCount: number;
  unmatchedCount: number;
  unmatched: UnmatchedLine[];
}

const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const money = (v: number | null | undefined) =>
  v === null || v === undefined ? '—' : `₹${inr.format(v)}`;

export default function BankReconciliationReport() {
  const router = useRouter();
  const [accounts, setAccounts] = useState<AccountPosition[]>([]);
  const [selected, setSelected] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchReportDataset<{ accounts?: AccountPosition[] }>('accounts.reconciliation')
      .then((payload) => {
        if (cancelled) return;
        const list = Array.isArray(payload?.accounts) ? payload.accounts : [];
        setAccounts(list);
        setSelected((s) => s || list[0]?.id || '');
      })
      .catch(
        (e) => !cancelled && setLoadError(e instanceof Error ? e.message : 'Failed to load report')
      )
      .finally(() => !cancelled && setIsLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const account = useMemo(
    () => accounts.find((a) => a.id === selected) ?? null,
    [accounts, selected]
  );
  const statusLink = (status?: string) =>
    `/reports/accounts/reconciliation/status?account=${encodeURIComponent(account?.name ?? '')}${status ? `&status=${status}` : ''}`;
  const total = account ? account.reconciledCount + account.unmatchedCount : 0;

  return (
    <div className="w-full p-3">
      <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
        <div>
          <h1 className="text-3xl font-bold mb-2">Bank Reconciliation Report</h1>
          <p className="text-gray-600">
            Book balance against the bank statement, with everything not yet reconciled
          </p>
        </div>
        <div className="flex gap-2">
          {accounts.length > 0 && (
            <select
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
              className="px-4 py-2 border rounded-lg"
              aria-label="Bank account"
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                  {a.bank ? ` (${a.bank})` : ''}
                </option>
              ))}
            </select>
          )}
          <Button
            variant="outline"
            disabled={!account}
            onClick={() =>
              account &&
              exportReport(`Bank Reconciliation - ${account.name}`, {
                ...account,
                unmatched: undefined,
              })
            }
          >
            <Download className="mr-2 h-4 w-4" />
            Export
          </Button>
        </div>
      </div>

      {isLoading && <p className="text-xs text-gray-400 mb-2">Loading…</p>}
      {loadError && <p className="text-sm text-red-600 mb-2">{loadError}</p>}
      {!isLoading && !loadError && accounts.length === 0 && (
        <Card>
          <CardContent className="py-8 text-center text-sm text-gray-600">
            No active bank accounts.{' '}
            <Link href="/finance/cash/bank-accounts" className="text-blue-600 hover:underline">
              Add a bank account
            </Link>{' '}
            and link it to its ledger account to reconcile it.
          </CardContent>
        </Card>
      )}

      {account && (
        <>
          {!account.linkedToLedger && (
            <p className="mb-3 rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              This bank account is not linked to a ledger account, so it has no book balance. Link
              it under Finance &gt; Bank accounts.
            </p>
          )}
          {account.bankBalance === null && (
            <p className="mb-3 rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              No bank statement imported yet for this account.
            </p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-3">
            <ClickableKPICard
              title="Book Balance"
              value={money(account.bookBalance)}
              color="blue"
              onClick={() => router.push(statusLink())}
            />
            <ClickableKPICard
              title="Bank Statement"
              value={money(account.bankBalance)}
              color="green"
              description={`${account.statementLines} statement lines`}
              onClick={() => router.push(statusLink())}
            />
            <ClickableKPICard
              title="Unexplained Difference"
              value={money(account.difference)}
              color="orange"
              onClick={() => router.push(statusLink('Unmatched'))}
            />
            <ClickableKPICard
              title="Reconciled"
              value={total ? `${percentOf(account.reconciledCount, total)}%` : '—'}
              color="purple"
              description={`${account.reconciledCount} of ${total} lines`}
              onClick={() => router.push(statusLink('Reconciled'))}
            />
          </div>

          <Card className="mb-3">
            <div className="flex items-center justify-between px-6 py-4">
              <h3 className="text-lg font-semibold">Not Yet Reconciled ({account.unmatchedCount})</h3>
              <Link
                href="/finance/cash/bank-reconciliation"
                className="text-sm text-blue-600 hover:underline"
              >
                Reconcile in Finance
              </Link>
            </div>
            <CardContent className="p-0">
              <table className="w-full">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">Date</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">Side</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">
                      Description
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">
                      Reference
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-500">
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(account.unmatched ?? []).length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-sm text-gray-500">
                        Everything is reconciled.
                      </td>
                    </tr>
                  )}
                  {(account.unmatched ?? []).map((line) => (
                    <ClickableTableRow
                      key={line.id}
                      onClick={() => router.push('/finance/cash/bank-reconciliation')}
                    >
                      <td className="px-4 py-3 text-sm">{line.date}</td>
                      <td className="px-4 py-3 text-sm">
                        {line.side === 'Bank' ? 'Bank statement' : 'Books'}
                      </td>
                      <td className="px-4 py-3 text-sm">{line.description}</td>
                      <td className="px-4 py-3 text-sm text-gray-500">{line.reference}</td>
                      <td
                        className={`px-4 py-3 text-sm text-right font-semibold ${line.amount >= 0 ? 'text-green-600' : 'text-red-600'}`}
                      >
                        {line.amount >= 0 ? '+' : '−'}
                        {money(Math.abs(line.amount))}
                      </td>
                    </ClickableTableRow>
                  ))}
                </tbody>
              </table>
              {account.unmatchedCount > (account.unmatched ?? []).length && (
                <p className="px-4 py-2 text-xs text-gray-500">
                  Showing the latest {(account.unmatched ?? []).length}.{' '}
                  <Link href={statusLink('Unmatched')} className="text-blue-600 hover:underline">
                    See all {account.unmatchedCount}
                  </Link>
                </p>
              )}
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Card>
              <CardHeader>
                <CardTitle>Bank Side</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <Row label="Bank statement balance" value={money(account.bankBalance)} />
                <Row
                  label="Add: deposits in transit (in books, not on statement)"
                  value={`+${money(account.depositsInTransit)}`}
                />
                <Row
                  label="Less: outstanding payments (in books, not on statement)"
                  value={`−${money(account.outstandingPayments)}`}
                />
                <Row
                  label="Adjusted bank balance"
                  value={money(account.adjustedBankBalance)}
                  strong
                />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Book Side</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <Row label="Book balance" value={money(account.bookBalance)} />
                <Row
                  label="Add: bank credits not yet recorded"
                  value={`+${money(account.unrecordedCredits)}`}
                />
                <Row
                  label="Less: bank charges and debits not yet recorded"
                  value={`−${money(account.unrecordedDebits)}`}
                />
                <Row
                  label="Adjusted book balance"
                  value={money(account.adjustedBookBalance)}
                  strong
                />
                <div className="border-t pt-2">
                  <Row label="Unexplained difference" value={money(account.difference)} strong />
                </div>
                <p className="text-xs text-gray-500">
                  Last reconciled: {account.lastReconciled || 'never'}
                  {account.lastStatus
                    ? ` (latest reconciliation ${(account.lastStatus ?? '').toLowerCase()})`
                    : ''}
                </p>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${strong ? 'font-semibold border-t pt-2' : ''}`}>
      <span className="text-gray-600">{label}</span>
      <span>{value}</span>
    </div>
  );
}
