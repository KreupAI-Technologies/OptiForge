'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { bookAmount } from '@/components/finance/books/book-amounts';
import { VoucherTable } from '@/components/finance/books/VoucherTable';
import { PeriodControls, StatementFrame } from '@/components/finance/statements/StatementParts';
import { resolvePeriod, type PeriodKey } from '@/components/finance/statements/statement-periods';
import { Button, buttonVariants } from '@/components/ui/button';
import { useLoader } from '@/components/ui/LiveTabShell';
import { dateText } from '@/lib/date-text';
import { BooksService } from '@/services/books.service';

/** Every voucher of the period, by date, and the ones still outside the books. */
function DayBook() {
  const waitingFirst = useSearchParams().get('show') === 'waiting';
  const [tab, setTab] = useState<'books' | 'waiting'>(waitingFirst ? 'waiting' : 'books');
  const [period, setPeriod] = useState<PeriodKey>('this-month');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const [type, setType] = useState('all');
  const range = useMemo(() => resolvePeriod(period, new Date(), custom), [period, custom]);
  const book = useLoader(
    () =>
      BooksService.dayBook({
        startDate: range.from,
        endDate: range.to,
        voucherType: type === 'all' ? undefined : type,
      }),
    [range.from, range.to, type],
  );
  const waiting = useLoader(() => BooksService.waiting(), []);
  const shown = tab === 'books' ? book : waiting;
  const cur = book.data?.currency ?? '';
  return (
    <StatementFrame
      title="Day Book"
      subtitle={book.data ? `${dateText(book.data.startDate)} to ${dateText(book.data.endDate)}` : 'Every voucher, by date'}
      loading={shown.loading}
      error={shown.error}
      onRetry={shown.retry}
      controls={
        <>
          <div className="flex gap-1">
            <Button variant={tab === 'books' ? 'default' : 'outline'} onClick={() => setTab('books')}>
              In the books
            </Button>
            <Button variant={tab === 'waiting' ? 'default' : 'outline'} onClick={() => setTab('waiting')}>
              Not in the books{waiting.data ? ` (${waiting.data.vouchers.length})` : ''}
            </Button>
          </div>
          {tab === 'books' && (
            <PeriodControls period={period} onPeriod={setPeriod} custom={custom} onCustom={setCustom} />
          )}
          <Link href="/finance/vouchers" className={buttonVariants({ variant: 'outline' })}>
            <Plus /> New voucher
          </Link>
        </>
      }
    >
      {tab === 'books' && book.data && (
        <>
          <div className="flex flex-wrap gap-2">
            <Button variant={type === 'all' ? 'default' : 'outline'} size="sm" onClick={() => setType('all')}>
              All types
            </Button>
            {book.data.byType.map((t) => (
              <Button
                key={t.voucherType}
                variant={type === t.voucherType ? 'default' : 'outline'}
                size="sm"
                onClick={() => setType(t.voucherType)}
              >
                {t.voucherType} ({t.count}), {bookAmount(t.amount, cur)}
              </Button>
            ))}
          </div>
          {book.data.truncated && (
            <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              {book.data.count} vouchers match. The first {book.data.vouchers.length} are shown; choose a shorter period for the rest.
            </p>
          )}
          <VoucherTable vouchers={book.data.vouchers} currency={cur} empty="No vouchers in this period." />
          <p className="text-right text-sm font-semibold text-gray-900">
            {book.data.count} vouchers, {bookAmount(book.data.total, cur)}
          </p>
        </>
      )}
      {tab === 'waiting' && waiting.data && (
        <VoucherTable
          vouchers={waiting.data.vouchers}
          currency={waiting.data.currency}
          empty="Every voucher is in the books."
          onChange={() => {
            waiting.retry();
            book.retry();
          }}
        />
      )}
    </StatementFrame>
  );
}

export default function DayBookPage() {
  return (
    <Suspense fallback={null}>
      <DayBook />
    </Suspense>
  );
}
