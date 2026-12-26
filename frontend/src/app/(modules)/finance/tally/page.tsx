'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Download, Loader2, Upload } from 'lucide-react';
import { bookAmount, drCr } from '@/components/finance/books/book-amounts';
import { saveBlob } from '@/components/finance/statements/statement-periods';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useLoader } from '@/components/ui/LiveTabShell';
import { toast } from '@/hooks/use-toast';
import { dateText } from '@/lib/date-text';
import { BooksService } from '@/services/books.service';
import {
  TallyService,
  type TallyImportResult,
  type TallyLedgerKind,
  type TallyPreview,
} from '@/services/tally.service';

const FIELD = 'h-8 rounded border border-gray-300 px-2 text-sm';
const CARD = 'space-y-2 rounded-lg border border-gray-200 bg-white p-3 text-sm';

const reason = (e: unknown) => (e instanceof Error ? e.message : 'Please try again');

function SendToTally() {
  // Starts on the company's own financial year to date.
  const year = useLoader(() => BooksService.groupSummary({}), []);
  const [from, setStart] = useState('');
  const [to, setEnd] = useState('');
  const startDate = from || year.data?.startDate || '';
  const endDate = to || year.data?.endDate || '';
  const [busy, setBusy] = useState<'masters' | 'vouchers' | null>(null);
  const download = async (what: 'masters' | 'vouchers') => {
    setBusy(what);
    try {
      saveBlob(await TallyService.export(what, { startDate, endDate }), `tally-${what}-${startDate}-to-${endDate}.xml`);
    } catch (e) {
      toast({ title: 'The file was not made', description: reason(e), variant: 'destructive' });
    } finally {
      setBusy(null);
    }
  };
  return (
    <section className={CARD}>
      <h2 className="font-semibold text-gray-900">Send to Tally</h2>
      <p className="text-gray-600">
        In Tally, import the ledgers first (Import, Masters), then the vouchers (Import, Transactions). Ledgers carry
        their balance on the first day of the period.
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1">
          From
          <input type="date" className={FIELD} value={startDate} onChange={(e) => setStart(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1">
          To
          <input type="date" className={FIELD} value={endDate} onChange={(e) => setEnd(e.target.value)} />
        </label>
        {(['masters', 'vouchers'] as const).map((what) => (
          <Button
            key={what}
            variant="outline"
            onClick={() => void download(what)}
            disabled={busy !== null || !startDate || !endDate}
          >
            {busy === what ? <Loader2 className="animate-spin" /> : <Download />}
            {what === 'masters' ? 'Ledgers' : 'Vouchers'}
          </Button>
        ))}
      </div>
    </section>
  );
}

function Parties({ plan, kind }: { plan: TallyPreview; kind: Exclude<TallyLedgerKind, 'account'> }) {
  const rows = plan.ledgers.filter((l) => l.kind === kind);
  if (!rows.length) return null;
  const fresh = rows.filter((l) => l.action === 'new').length;
  return (
    <p>
      {kind === 'Customer' ? 'Customers' : 'Suppliers'}: {rows.length - fresh} already here, {fresh} new.
    </p>
  );
}

function Problems({ title, rows }: { title: string; rows: { voucher: string; reason: string }[] }) {
  if (!rows.length) return null;
  return (
    <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-red-800">
      <h3 className="font-semibold">{title}</h3>
      <ul className="mt-1 max-h-64 list-disc overflow-y-auto pl-5">
        {rows.map((p, i) => (
          <li key={i}>
            {p.voucher}: {p.reason}
          </li>
        ))}
      </ul>
    </div>
  );
}

function BringFromTally() {
  const [file, setFile] = useState<File | null>(null);
  const [plan, setPlan] = useState<TallyPreview | null>(null);
  const [accounts, setAccounts] = useState<Record<string, string>>({});
  const [openingDate, setOpeningDate] = useState('');
  const [reading, setReading] = useState(false);
  const [asking, setAsking] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [result, setResult] = useState<TallyImportResult | null>(null);
  const chart = useLoader(() => BooksService.voucherLedgers(), []);

  const read = async (f: File, chosen: Record<string, string>, date: string) => {
    setReading(true);
    try {
      const next = await TallyService.preview(f, { accounts: chosen, openingDate: date || undefined });
      setPlan(next);
      setOpeningDate(next.openingDate);
    } catch (e) {
      setPlan(null);
      toast({ title: 'The file was not read', description: reason(e), variant: 'destructive' });
    } finally {
      setReading(false);
    }
  };
  const pick = (f: File | null) => {
    setFile(f);
    setPlan(null);
    setResult(null);
    setAccounts({});
    if (f) void read(f, {}, '');
  };
  const choose = (name: string, id: string) => {
    const next = { ...accounts, [name]: id };
    setAccounts(next);
    if (file) void read(file, next, openingDate);
  };
  const run = async () => {
    if (!file) return;
    setAsking(false);
    setProgress('Entering the ledgers');
    try {
      const done = await TallyService.importAll(file, { accounts, openingDate }, (posted, left) =>
        setProgress(`${posted} vouchers entered, ${left} to go`),
      );
      setResult(done);
      await read(file, {}, openingDate);
    } catch (e) {
      toast({
        title: 'The import stopped',
        description: `${reason(e)}. What was entered stays; import the same file again to go on.`,
        variant: 'destructive',
      });
    } finally {
      setProgress(null);
    }
  };

  const ledgers = plan?.ledgers.filter((l) => l.kind === 'account') ?? [];
  const openings = plan?.ledgers.filter((l) => l.opening && !l.openingNote) ?? [];
  const fresh = plan?.ledgers.filter((l) => l.action !== 'linked').length ?? 0;
  const nothing = !!plan && !plan.vouchers.ready && !openings.length && !fresh;
  return (
    <section className={CARD}>
      <h2 className="font-semibold text-gray-900">Bring from Tally</h2>
      <p className="text-gray-600">
        In Tally, export Masters and then the Day Book as XML (Data Interchange). Bring in the Masters file first.
        Nothing is entered until you press Import, and the same file can be brought in again without entering anything
        twice.
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1">
          XML file from Tally
          <input
            type="file"
            accept=".xml,text/xml,application/xml"
            className="text-sm"
            disabled={progress !== null}
            onChange={(e) => pick(e.target.files?.[0] ?? null)}
          />
        </label>
        {plan && plan.ledgers.length > 0 && (
          <label className="flex flex-col gap-1">
            Opening balances as on
            <input
              type="date"
              className={FIELD}
              value={openingDate}
              onChange={(e) => setOpeningDate(e.target.value)}
              disabled={progress !== null}
            />
          </label>
        )}
        {plan && (
          <Button onClick={() => setAsking(true)} disabled={reading || progress !== null || nothing}>
            <Upload /> Import
          </Button>
        )}
        {(reading || progress) && (
          <span className="flex items-center gap-2 text-gray-600" role="status">
            <Loader2 className="h-4 w-4 animate-spin" /> {progress ?? 'Reading the file'}
          </span>
        )}
      </div>

      {result && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-green-900">
          <p className="font-medium">
            {result.created} new ledgers, {result.openings} opening balances and {result.posted} vouchers entered.
          </p>
          {result.remaining > 0 && (
            <p>{result.remaining} vouchers were not tried. Mend the ones below, then import the file again.</p>
          )}
          <p>
            See them in the{' '}
            <Link className="underline" href="/finance/books/day-book">
              day book
            </Link>
            , then run the{' '}
            <Link className="underline" href="/finance/books/tally-check">
              tally check
            </Link>
            .
          </p>
        </div>
      )}
      <Problems title="Could not be entered" rows={result?.failed ?? []} />

      {plan && plan.ledgers.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-semibold text-gray-900">Ledgers</h3>
          <Parties plan={plan} kind="Customer" />
          <Parties plan={plan} kind="Vendor" />
          {plan.openingDifference !== 0 && (
            <p className="text-amber-800">
              The opening balances differ by {drCr(plan.openingDifference, plan.currency)}. The difference goes to
              Opening Balance Equity, so the books still balance.
            </p>
          )}
          {ledgers.length > 0 && (
            <div className="max-h-96 overflow-auto">
              <table className="of-table w-full">
                <thead>
                  <tr>
                    <th className="text-left">Ledger in Tally</th>
                    <th className="text-left">Group</th>
                    <th className="text-right">Opening balance</th>
                    <th className="text-left">Account here</th>
                  </tr>
                </thead>
                <tbody>
                  {ledgers.map((l) => (
                    <tr key={l.name}>
                      <td>{l.name}</td>
                      <td>{l.group}</td>
                      <td className="text-right tabular-nums">
                        {l.opening ? drCr(l.opening, plan.currency) : ''}
                        {l.openingNote && <span className="block text-xs text-gray-500">{l.openingNote}</span>}
                      </td>
                      <td>
                        {l.action === 'linked' ? (
                          l.targetName
                        ) : (
                          <select
                            className={`${FIELD} w-full`}
                            aria-label={`Account for ${l.name}`}
                            value={l.targetId ?? 'new'}
                            disabled={reading || progress !== null}
                            onChange={(e) => choose(l.name, e.target.value)}
                          >
                            <option value="new">New account</option>
                            {l.targetId && !chart.data && <option value={l.targetId}>{l.targetName}</option>}
                            {(chart.data?.ledgers ?? [])
                              .filter((a) => a.kind === 'account')
                              .map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.code} {a.name}
                                </option>
                              ))}
                          </select>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {plan && plan.vouchers.found > 0 && (
        <div className="space-y-2">
          <h3 className="font-semibold text-gray-900">
            Vouchers{plan.from && plan.to ? `, ${dateText(plan.from)} to ${dateText(plan.to)}` : ''}
          </h3>
          <ul className="max-w-xl divide-y divide-gray-100">
            {plan.vouchers.byType.map((t) => (
              <li key={t.voucherType} className="flex justify-between gap-3 py-1">
                <span>
                  {t.count} {t.voucherType}
                </span>
                <span className="tabular-nums">{bookAmount(t.amount, plan.currency)}</span>
              </li>
            ))}
            {plan.vouchers.already > 0 && <li className="py-1 text-gray-600">{plan.vouchers.already} already entered</li>}
            {plan.vouchers.skipped.map((s) => (
              <li key={s.reason} className="py-1 text-gray-600">
                {s.count} left out. {s.reason}
              </li>
            ))}
          </ul>
          <Problems title={`Need attention: ${plan.vouchers.problemCount}`} rows={plan.vouchers.problems} />
        </div>
      )}

      <ConfirmDialog
        isOpen={asking}
        onClose={() => setAsking(false)}
        onConfirm={() => void run()}
        title="Import from Tally"
        message={`This enters ${openings.length} opening balances and ${plan?.vouchers.ready ?? 0} vouchers in the ledger, each on its own date.`}
        confirmLabel="Import"
      />
    </section>
  );
}

/** Ledgers and vouchers to and from Tally, as Tally's own XML. */
export default function TallyPage() {
  return (
    <div className="w-full space-y-2 p-3">
      <div>
        <h1 className="text-xl font-semibold text-gray-900">Tally Import and Export</h1>
        <p className="text-sm text-gray-600">Move ledgers, opening balances and vouchers between Tally and these books</p>
      </div>
      <BringFromTally />
      <SendToTally />
    </div>
  );
}
