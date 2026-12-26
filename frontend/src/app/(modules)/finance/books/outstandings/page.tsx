'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { DataGrid } from '@/components/data-grid';
import { bookAmount, drCr, orBlank } from '@/components/finance/books/book-amounts';
import { Figure, StatementFrame } from '@/components/finance/statements/StatementParts';
import { Button } from '@/components/ui/button';
import { useLoader } from '@/components/ui/LiveTabShell';
import { dateText } from '@/lib/date-text';
import { BooksService, type PartySide } from '@/services/books.service';

/** Bills not yet settled, and what each party owes or is owed by the ledger. */
function Outstandings() {
  const [side, setSide] = useState<PartySide>(useSearchParams().get('side') === 'Vendor' ? 'Vendor' : 'Customer');
  const [view, setView] = useState<'bills' | 'parties'>('bills');
  const { data, loading, error, retry } = useLoader(() => BooksService.outstandings(side), [side]);
  const cur = data?.currency;
  const customer = side === 'Customer';
  const bills = (data?.parties ?? []).flatMap((p) => p.bills.map((b) => ({ ...b, partyName: p.partyName })));
  return (
    <StatementFrame
      title="Bills Outstanding"
      subtitle={data ? `As of ${dateText(data.asOf)}` : 'Bills not yet settled'}
      loading={loading}
      error={error}
      onRetry={retry}
      controls={
        <>
          <div className="flex gap-1">
            <Button variant={customer ? 'default' : 'outline'} onClick={() => setSide('Customer')}>
              Receivable
            </Button>
            <Button variant={customer ? 'outline' : 'default'} onClick={() => setSide('Vendor')}>
              Payable
            </Button>
          </div>
          <div className="flex gap-1">
            <Button variant={view === 'bills' ? 'default' : 'outline'} onClick={() => setView('bills')}>
              By bill
            </Button>
            <Button variant={view === 'parties' ? 'default' : 'outline'} onClick={() => setView('parties')}>
              By party
            </Button>
          </div>
        </>
      }
    >
      {data && (
        <>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-4">
            <Figure label="Bills pending" value={bookAmount(data.totals.pending, cur)} />
            <Figure label="Overdue" value={bookAmount(data.totals.overdue, cur)} tone={data.totals.overdue ? 'text-red-600' : undefined} />
            <Figure
              label="Not set against a bill"
              value={bookAmount(data.totals.onAccount, cur)}
              note="Advances show as a negative amount"
            />
            <Figure
              label="Ledger balance of the parties"
              value={bookAmount(data.totals.ledgerBalance, cur)}
              note={data.noParty ? `${bookAmount(data.noParty, cur)} more is posted without a party` : undefined}
            />
          </div>
          <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
            {view === 'bills' ? (
              <DataGrid key={`bills-${side}`}>
                <thead>
                  <tr>
                    <th>{customer ? 'Customer' : 'Supplier'}</th>
                    <th>Bill</th>
                    <th>Date</th>
                    <th>Due</th>
                    <th className="text-right">Days overdue</th>
                    <th className="text-right">Bill amount</th>
                    <th className="text-right">Pending</th>
                  </tr>
                </thead>
                <tbody>
                  {bills.map((b) => (
                    <tr key={b.id}>
                      <td>{b.partyName}</td>
                      <td>
                        {b.source === 'invoice' ? (
                          <Link href={`/finance/invoices/view/${b.id}`} className="text-primary-700 hover:underline">
                            {b.number}
                          </Link>
                        ) : (
                          b.number
                        )}
                      </td>
                      <td className="whitespace-nowrap">{dateText(b.date)}</td>
                      <td className="whitespace-nowrap">{dateText(b.dueDate)}</td>
                      <td className={`text-right tabular-nums ${b.overdueDays ? 'text-red-600' : ''}`}>{b.overdueDays || ''}</td>
                      <td className="text-right tabular-nums">{bookAmount(b.amount, cur)}</td>
                      <td className="text-right font-medium tabular-nums">{bookAmount(b.pending, cur)}</td>
                    </tr>
                  ))}
                  {!bills.length && (
                    <tr>
                      <td colSpan={7} className="text-gray-500">
                        No bills are pending.
                      </td>
                    </tr>
                  )}
                </tbody>
              </DataGrid>
            ) : (
              <DataGrid key={`parties-${side}`}>
                <thead>
                  <tr>
                    <th>{customer ? 'Customer' : 'Supplier'}</th>
                    <th className="text-right">Bills</th>
                    <th className="text-right">Pending</th>
                    <th className="text-right">Overdue</th>
                    <th className="text-right">Not set against a bill</th>
                    <th className="text-right">Ledger balance</th>
                  </tr>
                </thead>
                <tbody>
                  {data.parties.map((p) => (
                    <tr key={p.partyId}>
                      <td>{p.partyName}</td>
                      <td className="text-right tabular-nums">{p.bills.length || ''}</td>
                      <td className="text-right tabular-nums">{orBlank(p.pending, cur)}</td>
                      <td className="text-right tabular-nums text-red-600">{orBlank(p.overdue, cur)}</td>
                      <td className="text-right tabular-nums">{orBlank(p.onAccount, cur)}</td>
                      <td className="text-right font-medium tabular-nums">
                        {drCr(customer ? p.ledgerBalance : -p.ledgerBalance, cur)}
                      </td>
                    </tr>
                  ))}
                  {!data.parties.length && (
                    <tr>
                      <td colSpan={6} className="text-gray-500">
                        Nothing is outstanding.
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

export default function OutstandingsPage() {
  return (
    <Suspense fallback={null}>
      <Outstandings />
    </Suspense>
  );
}
