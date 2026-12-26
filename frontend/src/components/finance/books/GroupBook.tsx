'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { DataGrid } from '@/components/data-grid';
import { Figure, PeriodControls, StatementFrame } from '@/components/finance/statements/StatementParts';
import { resolvePeriod, type PeriodKey } from '@/components/finance/statements/statement-periods';
import { useLoader } from '@/components/ui/LiveTabShell';
import { dateText } from '@/lib/date-text';
import { BooksService, type PathStep } from '@/services/books.service';
import { bookAmount, drCr, orBlank } from './book-amounts';

export const ledgerHref = (id: string, range: { from?: string; to?: string }) => {
  const q = new URLSearchParams();
  if (range.from) q.set('from', range.from);
  if (range.to) q.set('to', range.to);
  return `/finance/books/ledger/${id}${q.size ? `?${q}` : ''}`;
};

/** Where you are in the chart of accounts, each step a way back up. */
export function BookPath({ path, onOpen }: { path: PathStep[]; onOpen: (id: string | null) => void }) {
  return (
    <nav aria-label="Account group" className="flex flex-wrap items-center gap-1 text-sm">
      <button onClick={() => onOpen(null)} className="text-primary-700 hover:underline">
        All groups
      </button>
      {path.map((step, i) => (
        <span key={step.id} className="flex items-center gap-1">
          <ChevronRight className="h-3.5 w-3.5 text-gray-400" />
          {i === path.length - 1 ? (
            <span className="font-medium text-gray-900">{step.name}</span>
          ) : (
            <button onClick={() => onOpen(step.id)} className="text-primary-700 hover:underline">
              {step.name}
            </button>
          )}
        </span>
      ))}
    </nav>
  );
}

/** Accounts with opening, movement and closing. The whole chart opens group by group; `cash` lists cash and bank only. */
export function GroupBook({
  title,
  subtitle,
  scope,
  startAt = null,
}: {
  title: string;
  subtitle: string;
  scope?: 'cash';
  startAt?: string | null;
}) {
  const [period, setPeriod] = useState<PeriodKey>('fy-to-date');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const [group, setGroup] = useState<string | null>(startAt);
  const range = useMemo(() => resolvePeriod(period, new Date(), custom), [period, custom]);
  const { data, loading, error, retry } = useLoader(
    () =>
      BooksService.groupSummary({
        startDate: range.from,
        endDate: range.to,
        accountId: group ?? undefined,
        scope,
      }),
    [range.from, range.to, group, scope],
  );
  const cur = data?.currency;
  return (
    <StatementFrame
      title={title}
      subtitle={data ? `${dateText(data.startDate)} to ${dateText(data.endDate)}` : subtitle}
      loading={loading}
      error={error}
      onRetry={retry}
      controls={<PeriodControls period={period} onPeriod={setPeriod} custom={custom} onCustom={setCustom} />}
    >
      {data && (
        <>
          {scope !== 'cash' && <BookPath path={data.path} onOpen={setGroup} />}
          {scope === 'cash' && (
            <div className="grid grid-cols-1 gap-2 md:grid-cols-4">
              <Figure label="Opening" value={drCr(data.totals.opening, cur) || bookAmount(0, cur)} />
              <Figure label="Received" value={bookAmount(data.totals.debit, cur)} />
              <Figure label="Paid" value={bookAmount(data.totals.credit, cur)} />
              <Figure label="Closing" value={drCr(data.totals.closing, cur) || bookAmount(0, cur)} />
            </div>
          )}
          <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
            <DataGrid>
              <thead>
                <tr>
                  <th>Particulars</th>
                  <th className="text-right">Opening</th>
                  <th className="text-right">Debit</th>
                  <th className="text-right">Credit</th>
                  <th className="text-right">Closing</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <span className="mr-2 font-mono text-xs text-gray-400">{r.code}</span>
                      {r.isGroup ? (
                        <button onClick={() => setGroup(r.id)} className="font-medium text-primary-700 hover:underline">
                          {r.name}
                        </button>
                      ) : (
                        <Link href={ledgerHref(r.id, range)} className="text-primary-700 hover:underline">
                          {r.name}
                        </Link>
                      )}
                    </td>
                    <td className="text-right tabular-nums">{drCr(r.opening, cur)}</td>
                    <td className="text-right tabular-nums">{orBlank(r.debit, cur)}</td>
                    <td className="text-right tabular-nums">{orBlank(r.credit, cur)}</td>
                    <td className="text-right font-medium tabular-nums">{drCr(r.closing, cur)}</td>
                  </tr>
                ))}
                {!data.rows.length && (
                  <tr>
                    <td colSpan={5} className="text-gray-500">
                      Nothing here in this period.
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot className="border-t-2 border-gray-300 bg-gray-50 font-semibold">
                <tr>
                  <td>Total</td>
                  <td className="text-right tabular-nums">{drCr(data.totals.opening, cur)}</td>
                  <td className="text-right tabular-nums">{orBlank(data.totals.debit, cur)}</td>
                  <td className="text-right tabular-nums">{orBlank(data.totals.credit, cur)}</td>
                  <td className="text-right tabular-nums">{drCr(data.totals.closing, cur)}</td>
                </tr>
              </tfoot>
            </DataGrid>
          </div>
        </>
      )}
    </StatementFrame>
  );
}
