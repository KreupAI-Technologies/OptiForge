'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { bookAmount, drCr } from '@/components/finance/books/book-amounts';
import {
  VOUCHER_KEYS,
  balanceLines,
  billTotal,
  cents,
  findLedger,
  ledgerLabel,
  ledgersFor,
  newLine,
  oldestFirst,
  settles,
  startLines,
  toVoucher,
  totals,
  type FormLine,
  type VoucherForm,
} from '@/components/finance/books/voucher-form';
import { Button, buttonVariants } from '@/components/ui/button';
import { ListSelect } from '@/components/ui/ListSelect';
import { useLoader } from '@/components/ui/LiveTabShell';
import { RecordOptions } from '@/components/ui/RecordOptions';
import { toast } from '@/hooks/use-toast';
import { dateText } from '@/lib/date-text';
import { localDay } from '@/lib/local-day';
import { BooksService, type OpenBill, type SavedVoucher, type VoucherType } from '@/services/books.service';

const SALES = '/finance/invoices/add';
const PURCHASE = '/finance/payables/bills';
const FIELD = 'h-8 w-full rounded border border-gray-300 px-2 text-sm';

const HINTS: Record<VoucherType, string> = {
  Contra: 'Moves money between cash and bank accounts.',
  Payment: 'Money going out: credit cash or bank, debit the supplier or expense.',
  Receipt: 'Money coming in: debit cash or bank, credit the customer or income.',
  Journal: 'Everything that does not touch cash or bank.',
};

const blank = (voucherType: VoucherType, date = localDay(new Date())): VoucherForm => ({
  voucherType,
  nature: '',
  date,
  reference: '',
  chequeNumber: '',
  chequeDate: '',
  narration: '',
  lines: startLines(voucherType),
});

/** Voucher entry from the keyboard, with the keys Tally uses. */
export default function VoucherEntryPage() {
  const router = useRouter();
  const { data, loading, error, retry } = useLoader(() => BooksService.voucherLedgers(), []);
  const [form, setForm] = useState<VoucherForm>(() => blank('Payment'));
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState<SavedVoucher | null>(null);
  const [bills, setBills] = useState<Map<string, OpenBill[]>>(new Map());
  const firstLedger = useRef<HTMLInputElement>(null);
  const ledgers = useMemo(() => data?.ledgers ?? [], [data]);
  const cur = data?.currency;
  const sums = totals(form.lines);
  const hasBank = form.lines.some((l) => findLedger(l.text, ledgers)?.isCash);

  const set = (patch: Partial<VoucherForm>) => setForm((f) => ({ ...f, ...patch }));
  const setLine = (key: number, patch: Partial<FormLine>) =>
    setForm((f) => ({ ...f, lines: f.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)) }));
  const changeType = useCallback((voucherType: VoucherType) => {
    setProblem(null);
    setForm((f) => (f.voucherType === voucherType ? f : { ...f, voucherType, lines: startLines(voucherType) }));
    firstLedger.current?.focus();
  }, []);

  const side = form.voucherType === 'Receipt' ? 'Customer' : form.voucherType === 'Payment' ? 'Vendor' : null;
  useEffect(() => {
    if (!side) return;
    let live = true;
    BooksService.outstandings(side)
      .then((o) => live && setBills(new Map(o.parties.map((p) => [p.partyId, p.bills]))))
      .catch((e) => live && setProblem(`The open bills could not be loaded: ${(e as Error).message}`));
    return () => {
      live = false;
    };
  }, [side, saved]);

  const save = useCallback(async () => {
    if (saving) return;
    const open = new Map([...bills.values()].flat().map((b) => [b.id, b]));
    const result = toVoucher(form, ledgers, open);
    if ('problem' in result) {
      setProblem(result.problem);
      return;
    }
    setProblem(null);
    setSaving(true);
    try {
      const v = await BooksService.createVoucher(result.voucher);
      setSaved(v);
      toast({ title: `Voucher ${v.voucherNumber}`, description: v.message });
      setForm(blank(form.voucherType, form.date));
      firstLedger.current?.focus();
      retry();
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      setSaving(false);
    }
  }, [saving, bills, form, ledgers, retry]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (e.ctrlKey && !e.shiftKey && !e.altKey && key === 'a') {
        e.preventDefault();
        void save();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      const type = VOUCHER_KEYS[e.key];
      if (type) {
        e.preventDefault();
        changeType(type);
      } else if (e.key === 'F8' || e.key === 'F9') {
        e.preventDefault();
        router.push(e.key === 'F8' ? SALES : PURCHASE);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [save, changeType, router]);

  return (
    <div className="w-full space-y-2 p-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Voucher Entry</h1>
          <p className="text-sm text-gray-600">{HINTS[form.voucherType]}</p>
        </div>
        <Link href="/finance/books/day-book?show=waiting" className={buttonVariants({ variant: 'outline' })}>
          Vouchers not in the books
        </Link>
      </div>

      <div className="flex flex-wrap gap-1" role="group" aria-label="Voucher type">
        {Object.entries(VOUCHER_KEYS).map(([key, type]) => (
          <Button
            key={key}
            variant={form.voucherType === type ? 'default' : 'outline'}
            aria-pressed={form.voucherType === type}
            onClick={() => changeType(type)}
          >
            {key} {type}
          </Button>
        ))}
        <Link href={SALES} className={buttonVariants({ variant: 'outline' })}>
          F8 Sales
        </Link>
        <Link href={PURCHASE} className={buttonVariants({ variant: 'outline' })}>
          F9 Purchase
        </Link>
      </div>

      {error && (
        <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          The ledgers could not be loaded: {error}{' '}
          <button onClick={retry} className="font-medium underline">
            Try again
          </button>
        </p>
      )}
      {saved && (
        <p className="rounded border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
          {saved.voucherNumber}: {saved.message}.
        </p>
      )}

      <form
        className="space-y-3 rounded-lg border border-gray-200 bg-white p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="grid grid-cols-1 gap-2 md:grid-cols-5">
          <label className="text-sm">
            <span className="mb-1 block text-xs text-gray-500">Date</span>
            <input type="date" required value={form.date} onChange={(e) => set({ date: e.target.value })} className={FIELD} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-gray-500">Kind</span>
            <ListSelect
              list="finance_voucher_nature"
              value={form.nature}
              onChange={(e) => set({ nature: e.target.value })}
              className={FIELD}
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-gray-500">Reference</span>
            <input value={form.reference} maxLength={100} onChange={(e) => set({ reference: e.target.value })} className={FIELD} />
          </label>
          {hasBank && (
            <>
              <label className="text-sm">
                <span className="mb-1 block text-xs text-gray-500">Cheque number</span>
                <input
                  value={form.chequeNumber}
                  maxLength={50}
                  onChange={(e) => set({ chequeNumber: e.target.value })}
                  className={FIELD}
                />
              </label>
              <label className="text-sm">
                <span className="mb-1 block text-xs text-gray-500">Cheque date</span>
                <input type="date" value={form.chequeDate} onChange={(e) => set({ chequeDate: e.target.value })} className={FIELD} />
              </label>
            </>
          )}
        </div>

        <datalist id="voucher-ledgers">
          {ledgersFor(form.voucherType, ledgers).map((l) => (
            <option key={`${l.kind}-${l.id}`} value={ledgerLabel(l)} />
          ))}
        </datalist>
        <div className="overflow-x-auto">
          <table className="of-table w-full">
            <thead>
              <tr>
                <th className="w-20">Dr / Cr</th>
                <th>Ledger</th>
                <th className="w-48">Cost centre</th>
                <th className="w-40 text-right">Debit</th>
                <th className="w-40 text-right">Credit</th>
                <th className="w-10">
                  <span className="sr-only">Remove</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {form.lines.map((line, i) => {
                const ledger = findLedger(line.text, ledgers);
                const open = settles(form.voucherType, ledger) ? (bills.get(ledger!.id) ?? []) : [];
                const against = billTotal(line.bills);
                const amountBox = (
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    aria-label={`Amount, line ${i + 1}`}
                    value={line.amount}
                    onChange={(e) => setLine(line.key, { amount: e.target.value })}
                    onBlur={() => {
                      if (cents(line.amount)) setForm((f) => ({ ...f, lines: balanceLines(f.lines, line.key) }));
                    }}
                    className={`${FIELD} text-right tabular-nums`}
                  />
                );
                return (
                  <tr key={line.key} className="align-top">
                    <td>
                      <select
                        aria-label={`Debit or credit, line ${i + 1}`}
                        value={line.side}
                        onChange={(e) => setLine(line.key, { side: e.target.value as 'Dr' | 'Cr' })}
                        className={FIELD}
                      >
                        <option value="Dr">Dr</option>
                        <option value="Cr">Cr</option>
                      </select>
                    </td>
                    <td>
                      <input
                        ref={i === 0 ? firstLedger : undefined}
                        list="voucher-ledgers"
                        aria-label={`Ledger, line ${i + 1}`}
                        autoComplete="off"
                        placeholder={loading ? 'Loading ledgers' : 'Type a name or code'}
                        value={line.text}
                        onChange={(e) => setLine(line.key, { text: e.target.value, bills: {} })}
                        className={FIELD}
                      />
                      {ledger && (
                        <p className="mt-1 text-xs text-gray-500">Balance: {drCr(ledger.balance, cur) || bookAmount(0, cur)}</p>
                      )}
                      {open.length > 0 && (
                        <div className="mt-2 rounded border border-gray-200 p-2 text-xs">
                          <div className="mb-1 flex items-center justify-between gap-2">
                            <span className="font-medium text-gray-900">Set against bills</span>
                            <button
                              type="button"
                              className="text-primary-700 hover:underline disabled:opacity-50"
                              disabled={!cents(line.amount)}
                              onClick={() => setLine(line.key, { bills: oldestFirst(line.amount, open) })}
                            >
                              Oldest first
                            </button>
                          </div>
                          {open.map((b) => (
                            <label key={b.id} className="flex items-center justify-between gap-2 py-0.5">
                              <span>
                                {b.number}, due {dateText(b.dueDate)}, {bookAmount(b.pending, cur)} pending
                              </span>
                              <input
                                type="number"
                                min="0"
                                max={b.pending}
                                step="0.01"
                                aria-label={`Amount against ${b.number}`}
                                value={line.bills[b.id] ?? ''}
                                onChange={(e) => setLine(line.key, { bills: { ...line.bills, [b.id]: e.target.value } })}
                                className="h-7 w-28 rounded border border-gray-300 px-2 text-right tabular-nums"
                              />
                            </label>
                          ))}
                          <p className={against > Number(line.amount || 0) ? 'text-red-600' : 'text-gray-500'}>
                            On account: {bookAmount(Number(line.amount || 0) - against, cur)}
                          </p>
                        </div>
                      )}
                    </td>
                    <td>
                      <select
                        aria-label={`Cost centre, line ${i + 1}`}
                        value={line.costCenter}
                        onChange={(e) => setLine(line.key, { costCenter: e.target.value })}
                        className={FIELD}
                      >
                        <option value="">None</option>
                        <RecordOptions of="costCenters" by="code" value={line.costCenter} />
                      </select>
                    </td>
                    <td>{line.side === 'Dr' && amountBox}</td>
                    <td>{line.side === 'Cr' && amountBox}</td>
                    <td>
                      {form.lines.length > 2 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove line ${i + 1}`}
                          onClick={() => set({ lines: form.lines.filter((l) => l.key !== line.key) })}
                        >
                          <Trash2 />
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="font-semibold">
              <tr>
                <td colSpan={3}>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      set({ lines: [...form.lines, newLine(sums.difference > 0 ? 'Cr' : 'Dr', sums.difference ? String(Math.abs(sums.difference)) : '')] })
                    }
                  >
                    <Plus /> Add line
                  </Button>
                  {sums.difference !== 0 && (
                    <span className="ml-3 text-sm font-normal text-red-600">Difference {drCr(sums.difference, cur)}</span>
                  )}
                </td>
                <td className="text-right tabular-nums">{bookAmount(sums.debit, cur)}</td>
                <td className="text-right tabular-nums">{bookAmount(sums.credit, cur)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>

        <label className="block text-sm">
          <span className="mb-1 block text-xs text-gray-500">Narration</span>
          <textarea
            rows={2}
            maxLength={1000}
            value={form.narration}
            onChange={(e) => set({ narration: e.target.value })}
            className="w-full rounded border border-gray-300 px-2 py-1 text-sm"
          />
        </label>

        {problem && (
          <p role="alert" className="text-sm text-red-600">
            {problem}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={saving || loading}>
            {saving ? 'Saving' : 'Save (Ctrl+A)'}
          </Button>
          <Button type="button" variant="outline" onClick={() => setForm(blank(form.voucherType, form.date))}>
            Clear
          </Button>
          {data?.approval && (
            <span className="text-xs text-gray-500">Another user approves a voucher before it enters the books.</span>
          )}
        </div>
      </form>
    </div>
  );
}
