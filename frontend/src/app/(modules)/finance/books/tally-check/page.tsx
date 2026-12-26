'use client';

import Link from 'next/link';
import { useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, RefreshCw } from 'lucide-react';
import { bookAmount, drCr } from '@/components/finance/books/book-amounts';
import { ledgerHref } from '@/components/finance/books/GroupBook';
import { StatementFrame } from '@/components/finance/statements/StatementParts';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useLoader } from '@/components/ui/LiveTabShell';
import { toast } from '@/hooks/use-toast';
import { dateText, dateTimeText } from '@/lib/date-text';
import { BooksService, type TallyCheck } from '@/services/books.service';

/** Checks whose two sides are counts, not money. */
const COUNTS = new Set(['vouchers', 'missing', 'banks']);

function CheckRow({ check, currency, onPostMissing }: { check: TallyCheck; currency: string; onPostMissing: () => void }) {
  const [open, setOpen] = useState(!check.ok);
  const show = (n: number) => (COUNTS.has(check.key) ? String(n) : bookAmount(n, currency));
  return (
    <li className="border-t border-gray-200 px-3 py-2 first:border-t-0">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="grid w-full grid-cols-1 items-center gap-2 text-left text-sm md:grid-cols-[1.25rem_minmax(0,2fr)_1fr_1fr_1fr_1rem]"
      >
        {check.ok ? (
          <CheckCircle2 className="h-4 w-4 text-green-700" aria-label="Agrees" />
        ) : (
          <AlertTriangle className="h-4 w-4 text-red-600" aria-label="Does not agree" />
        )}
        <span className="font-medium text-gray-900">{check.title}</span>
        <span className="md:text-right">
          <span className="block text-xs text-gray-500">{check.left.label}</span>
          <span className="tabular-nums">{show(check.left.amount)}</span>
        </span>
        <span className="md:text-right">
          <span className="block text-xs text-gray-500">{check.right.label}</span>
          <span className="tabular-nums">{show(check.right.amount)}</span>
        </span>
        <span className="md:text-right">
          <span className="block text-xs text-gray-500">Difference</span>
          <span className={`font-semibold tabular-nums ${check.ok ? 'text-gray-900' : 'text-red-600'}`}>{show(check.difference)}</span>
        </span>
        {open ? <ChevronDown className="h-4 w-4 text-gray-400" /> : <ChevronRight className="h-4 w-4 text-gray-400" />}
      </button>
      {open && (
        <div className="mt-2 space-y-2 border-t border-gray-100 pt-2 text-sm md:pl-7">
          {!check.ok && <p className="text-gray-700">{check.help}</p>}
          {check.fixable && (
            <Button size="sm" onClick={onPostMissing}>
              Post missing
            </Button>
          )}
          {check.items.length > 0 ? (
            <ul className="max-w-3xl divide-y divide-gray-100">
              {check.items.map((item, i) => (
                <li key={i} className="flex justify-between gap-3 py-1">
                  {item.href ? (
                    <Link href={item.href} className="text-primary-700 hover:underline">
                      {item.label}
                    </Link>
                  ) : (
                    <span>{item.label}</span>
                  )}
                  {item.amount !== undefined && <span className="tabular-nums">{bookAmount(item.amount, currency)}</span>}
                </li>
              ))}
            </ul>
          ) : (
            check.ok && <p className="text-gray-500">Both sides agree.</p>
          )}
        </div>
      )}
    </li>
  );
}

/** Do the books tally? Every total that lives in two places, side by side. */
export default function TallyCheckPage() {
  const { data, loading, error, retry } = useLoader(() => BooksService.tallyCheck(), []);
  const exceptions = useLoader(() => BooksService.exceptions(), []);
  const [asking, setAsking] = useState(false);
  const [posting, setPosting] = useState(false);
  const [failed, setFailed] = useState<{ document: string; reason: string }[]>([]);
  const missing = data?.checks.find((c) => c.key === 'missing')?.left.amount ?? 0;
  const postMissing = async () => {
    setPosting(true);
    try {
      const result = await BooksService.postMissing();
      setFailed(result.failed);
      toast({
        title: `${result.posted} documents entered in the ledger`,
        description: result.failed.length ? `${result.failed.length} could not be entered. The reasons are on the page.` : undefined,
      });
      retry();
      exceptions.retry();
    } catch (e) {
      toast({ title: 'Nothing was posted', description: (e as Error).message, variant: 'destructive' });
    } finally {
      setPosting(false);
      setAsking(false);
    }
  };
  const odd = exceptions.data;
  return (
    <StatementFrame
      title="Tally Check"
      subtitle={data ? `Checked ${dateTimeText(data.checkedAt)}` : 'Every total against the ledger'}
      loading={loading}
      error={error}
      onRetry={retry}
      controls={
        <>
          <Button variant="outline" onClick={retry} disabled={loading}>
            <RefreshCw /> Check again
          </Button>
          {data && (
            <p className={`self-center text-sm font-medium ${data.ok ? 'text-green-700' : 'text-red-600'}`}>
              {data.ok ? 'The books tally.' : `${data.failing} of ${data.checks.length} checks do not tally.`}
            </p>
          )}
        </>
      }
    >
      {data && (
        <>
          <ul className="rounded-lg border border-gray-200 bg-white">
            {data.checks.map((c) => (
              <CheckRow key={`${c.key}-${c.ok}`} check={c} currency={data.currency} onPostMissing={() => setAsking(true)} />
            ))}
          </ul>
          {failed.length > 0 && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              <h2 className="font-semibold">Could not be entered</h2>
              <ul className="mt-1 list-disc pl-5">
                {failed.map((f) => (
                  <li key={f.document}>
                    {f.document}: {f.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <section className="rounded-lg border border-gray-200 bg-white p-3 text-sm">
            <h2 className="font-semibold text-gray-900">Balances to look at</h2>
            {exceptions.error && <p className="text-red-600">{exceptions.error}</p>}
            {odd && !odd.negativeCash.length && !odd.wrongSide.length && (
              <p className="text-gray-500">No cash account went below zero, and no ledger is on the wrong side.</p>
            )}
            <ul className="divide-y divide-gray-100">
              {odd?.negativeCash.map((n) => (
                <li key={`${n.accountId}-${n.date}`} className="flex justify-between gap-3 py-1">
                  <Link href={ledgerHref(n.accountId, {})} className="text-primary-700 hover:underline">
                    {n.accountName} went below zero on {dateText(n.date)}
                  </Link>
                  <span className="tabular-nums">{drCr(n.balance, odd.currency)}</span>
                </li>
              ))}
              {odd?.wrongSide.map((w) => (
                <li key={w.accountId} className="flex justify-between gap-3 py-1">
                  <Link href={ledgerHref(w.accountId, {})} className="text-primary-700 hover:underline">
                    {w.accountName} should have a {w.expected.toLowerCase()} balance
                  </Link>
                  <span className="tabular-nums">{drCr(w.balance, odd.currency)}</span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
      <ConfirmDialog
        isOpen={asking}
        onClose={() => setAsking(false)}
        onConfirm={() => void postMissing()}
        loading={posting}
        title="Post missing documents"
        message={`This enters ${missing} documents in the ledger, each on its own date. The balances on the documents do not change, but the ledger and the statements will.`}
        confirmLabel="Post"
      />
    </StatementFrame>
  );
}
