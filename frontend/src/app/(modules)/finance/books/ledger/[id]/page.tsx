'use client';

import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useMemo, useState } from 'react';
import { DataGrid } from '@/components/data-grid';
import { bookAmount, drCr, orBlank } from '@/components/finance/books/book-amounts';
import { BookPath } from '@/components/finance/books/GroupBook';
import { Figure, PeriodControls, StatementFrame } from '@/components/finance/statements/StatementParts';
import { resolvePeriod, type PeriodKey } from '@/components/finance/statements/statement-periods';
import { Button } from '@/components/ui/button';
import { useLoader } from '@/components/ui/LiveTabShell';
import { dateText } from '@/lib/date-text';
import { BooksService } from '@/services/books.service';

const monthName = (month: string) =>
  new Date(`${month}-01T00:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

/** One ledger: month by month, then every voucher with the account on its other side. */
function LedgerBook() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const query = useSearchParams();
  const linked = { from: query.get('from') ?? '', to: query.get('to') ?? '' };
  const [period, setPeriod] = useState<PeriodKey>(linked.from && linked.to ? 'custom' : 'fy-to-date');
  const [custom, setCustom] = useState(linked);
  const [month, setMonth] = useState<string | null>(null);
  const [view, setView] = useState<'months' | 'vouchers'>('months');
  const range = useMemo(() => resolvePeriod(period, new Date(), custom), [period, custom]);
  const { data, loading, error, retry } = useLoader(
    () => BooksService.ledger(id, { startDate: range.from, endDate: range.to }),
    [id, range.from, range.to],
  );
  const cur = data?.currency;
  const entries = (data?.entries ?? []).filter((e) => !month || e.date.startsWith(month));
  const open = (m: string | null) => {
    setMonth(m);
    setView('vouchers');
  };
  return (
    <StatementFrame
      title={data ? data.account.name : 'Ledger'}
      subtitle={data ? `${data.account.code}, ${dateText(data.startDate)} to ${dateText(data.endDate)}` : 'Month by month and voucher by voucher'}
      loading={loading}
      error={error}
      onRetry={retry}
      controls={
        <>
          <PeriodControls
            period={period}
            onPeriod={(p) => {
              setPeriod(p);
              setMonth(null);
            }}
            custom={custom}
            onCustom={setCustom}
          />
          <div className="flex gap-1">
            <Button variant={view === 'months' ? 'default' : 'outline'} onClick={() => setView('months')}>
              Months
            </Button>
            <Button variant={view === 'vouchers' ? 'default' : 'outline'} onClick={() => open(null)}>
              Vouchers
            </Button>
          </div>
        </>
      }
    >
      {data && (
        <>
          <BookPath
            path={data.path}
            onOpen={(group) => router.push(`/finance/books/group-summary${group ? `?group=${group}` : ''}`)}
          />
          <div className="grid grid-cols-1 gap-2 md:grid-cols-4">
            <Figure label="Opening" value={drCr(data.opening, cur) || bookAmount(0, cur)} />
            <Figure label="Debits" value={bookAmount(data.months.reduce((s, m) => s + m.debit, 0), cur)} />
            <Figure label="Credits" value={bookAmount(data.months.reduce((s, m) => s + m.credit, 0), cur)} />
            <Figure label="Closing" value={drCr(data.closing, cur) || bookAmount(0, cur)} />
          </div>
          {data.truncated && (
            <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              There are more vouchers than fit here. Choose a shorter period to see them all.
            </p>
          )}
          <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
            {view === 'months' ? (
              <DataGrid key="months">
                <thead>
                  <tr>
                    <th>Month</th>
                    <th className="text-right">Debit</th>
                    <th className="text-right">Credit</th>
                    <th className="text-right">Closing</th>
                  </tr>
                </thead>
                <tbody>
                  {data.months.map((m) => (
                    <tr key={m.month}>
                      <td>
                        <button onClick={() => open(m.month)} className="text-primary-700 hover:underline">
                          {monthName(m.month)}
                        </button>
                      </td>
                      <td className="text-right tabular-nums">{orBlank(m.debit, cur)}</td>
                      <td className="text-right tabular-nums">{orBlank(m.credit, cur)}</td>
                      <td className="text-right font-medium tabular-nums">{drCr(m.closing, cur)}</td>
                    </tr>
                  ))}
                </tbody>
              </DataGrid>
            ) : (
              <DataGrid key={`vouchers-${month ?? 'all'}`}>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Particulars</th>
                    <th>Voucher type</th>
                    <th>Voucher no.</th>
                    <th className="text-right">Debit</th>
                    <th className="text-right">Credit</th>
                    <th className="text-right">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((e) => (
                    <tr key={e.id}>
                      <td className="whitespace-nowrap">{dateText(e.date)}</td>
                      <td>
                        <div>{e.particulars}</div>
                        {e.narration !== e.particulars && <div className="text-xs text-gray-500">{e.narration}</div>}
                      </td>
                      <td>{e.voucherType}</td>
                      <td>
                        {e.journalEntryId ? (
                          <Link href={`/finance/journal/${e.journalEntryId}`} className="text-primary-700 hover:underline">
                            {e.voucherNumber}
                          </Link>
                        ) : (
                          e.voucherNumber
                        )}
                      </td>
                      <td className="text-right tabular-nums">{orBlank(e.debit, cur)}</td>
                      <td className="text-right tabular-nums">{orBlank(e.credit, cur)}</td>
                      <td className="text-right tabular-nums">{drCr(e.balance, cur)}</td>
                    </tr>
                  ))}
                  {!entries.length && (
                    <tr>
                      <td colSpan={7} className="text-gray-500">
                        No vouchers in {month ? monthName(month) : 'this period'}.
                      </td>
                    </tr>
                  )}
                </tbody>
              </DataGrid>
            )}
          </div>
        </>
      )}
    </StatementFrame>
  );
}

export default function LedgerBookPage() {
  return (
    <Suspense fallback={null}>
      <LedgerBook />
    </Suspense>
  );
}
