import type { NewVoucher, OpenBill, PartySide, VoucherLedger, VoucherType } from '@/services/books.service';

export interface FormLine {
  key: number;
  side: 'Dr' | 'Cr';
  /** What is typed in the ledger box. */
  text: string;
  amount: string;
  costCenter: string;
  /** Amount set against each bill, by bill id. */
  bills: Record<string, string>;
}

export interface VoucherForm {
  voucherType: VoucherType;
  nature: string;
  date: string;
  reference: string;
  chequeNumber: string;
  chequeDate: string;
  narration: string;
  lines: FormLine[];
}

/** The keys Tally users know. Sales and purchase open the invoice screens. */
export const VOUCHER_KEYS: Record<string, VoucherType> = {
  F4: 'Contra',
  F5: 'Payment',
  F6: 'Receipt',
  F7: 'Journal',
};

let nextKey = 1;
export const newLine = (side: 'Dr' | 'Cr', amount = ''): FormLine => ({
  key: nextKey++,
  side,
  text: '',
  amount,
  costCenter: '',
  bills: {},
});

/** Tally starts a receipt with the credit and everything else with the debit. */
export const startLines = (type: VoucherType): FormLine[] =>
  type === 'Receipt' ? [newLine('Cr'), newLine('Dr')] : [newLine('Dr'), newLine('Cr')];

export const cents = (v: string | number): number => Math.round((Number(v) || 0) * 100);

/** What the ledger box shows and matches: the name, and the code or kind that tells two of a name apart. */
export const ledgerLabel = (l: VoucherLedger): string =>
  l.kind === 'account'
    ? `${l.name} (${l.code})`
    : `${l.name} (${l.kind === 'Customer' ? 'customer' : 'supplier'}${l.code ? ` ${l.code}` : ''})`;

/** The ledger a text names: its label, or its code or name when only one ledger has it. */
export function findLedger(text: string, ledgers: VoucherLedger[]): VoucherLedger | null {
  const wanted = text.trim().toLowerCase();
  if (!wanted) return null;
  const exact = ledgers.find((l) => ledgerLabel(l).toLowerCase() === wanted);
  if (exact) return exact;
  const close = ledgers.filter((l) => l.code.toLowerCase() === wanted || l.name.toLowerCase() === wanted);
  return close.length === 1 ? close[0] : null;
}

/** Ledgers that fit a line: contra takes only cash and bank, a journal never does. */
export function ledgersFor(type: VoucherType, ledgers: VoucherLedger[]): VoucherLedger[] {
  if (type === 'Contra') return ledgers.filter((l) => l.isCash);
  if (type === 'Journal') return ledgers.filter((l) => !l.isCash);
  return ledgers;
}

export const totals = (lines: FormLine[]) => {
  const sum = (side: 'Dr' | 'Cr') => lines.filter((l) => l.side === side).reduce((s, l) => s + cents(l.amount), 0);
  const debit = sum('Dr');
  const credit = sum('Cr');
  return { debit: debit / 100, credit: credit / 100, difference: (debit - credit) / 100 };
};

/**
 * Fills the amount that makes the voucher balance: into the first other line
 * that has none, else a new line on the short side.
 */
export function balanceLines(lines: FormLine[], after: number): FormLine[] {
  const { difference } = totals(lines);
  if (!difference) return lines;
  const side = difference > 0 ? 'Cr' : 'Dr';
  const amount = String(Math.abs(difference));
  const empty = lines.find((l) => l.key !== after && !cents(l.amount));
  if (empty) return lines.map((l) => (l === empty ? { ...l, side, amount } : l));
  return [...lines, newLine(side, amount)];
}

/** The party whose bills this voucher can settle: a customer on a receipt, a supplier on a payment. */
export function settles(type: VoucherType, ledger: VoucherLedger | null): PartySide | null {
  if (type === 'Receipt' && ledger?.kind === 'Customer') return 'Customer';
  if (type === 'Payment' && ledger?.kind === 'Vendor') return 'Vendor';
  return null;
}

/** Sets an amount against bills, oldest due first. */
export function oldestFirst(amount: string, bills: OpenBill[]): Record<string, string> {
  let left = cents(amount);
  const out: Record<string, string> = {};
  for (const b of [...bills].sort((x, y) => x.dueDate.localeCompare(y.dueDate))) {
    const take = Math.min(left, cents(b.pending));
    if (take <= 0) break;
    out[b.id] = String(take / 100);
    left -= take;
  }
  return out;
}

export const billTotal = (bills: Record<string, string>): number =>
  Object.values(bills).reduce((s, v) => s + cents(v), 0) / 100;

/** The voucher to send, or what is still wrong with the form. */
export function toVoucher(
  form: VoucherForm,
  ledgers: VoucherLedger[],
  openBills: Map<string, OpenBill>,
): { voucher: NewVoucher } | { problem: string } {
  const used = form.lines.filter((l) => l.text.trim() || cents(l.amount));
  const lines: NewVoucher['lines'] = [];
  for (const l of used) {
    const ledger = findLedger(l.text, ledgers);
    if (!ledger) return { problem: l.text.trim() ? `No ledger is called "${l.text.trim()}"` : 'Choose a ledger on every line' };
    if (cents(l.amount) <= 0) return { problem: `Enter an amount for ${ledger.name}` };
    const amount = cents(l.amount) / 100;
    const bills = settles(form.voucherType, ledger)
      ? Object.entries(l.bills).flatMap(([id, v]) => {
          const bill = openBills.get(id);
          return bill && cents(v) > 0
            ? [{ invoiceId: id, invoiceNumber: bill.number, invoiceAmount: bill.amount, amount: cents(v) / 100 }]
            : [];
        })
      : [];
    if (cents(billTotal(l.bills)) > cents(l.amount) && bills.length) {
      return { problem: `The bills of ${ledger.name} add up to more than the amount` };
    }
    lines.push({
      ...(ledger.kind === 'account' ? { accountId: ledger.id } : { partyType: ledger.kind, partyId: ledger.id }),
      debit: l.side === 'Dr' ? amount : 0,
      credit: l.side === 'Cr' ? amount : 0,
      ...(l.costCenter ? { costCenter: l.costCenter } : {}),
      ...(bills.length ? { bills } : {}),
    });
  }
  if (lines.length < 2) return { problem: 'A voucher needs at least two lines' };
  const { difference } = totals(used);
  if (difference) return { problem: `Debits and credits differ by ${Math.abs(difference)}` };
  if (!form.date) return { problem: 'Choose a date' };
  if (!form.narration.trim()) return { problem: 'Write a narration' };
  return {
    voucher: {
      voucherType: form.voucherType,
      nature: form.nature || 'Regular',
      date: form.date,
      narration: form.narration.trim(),
      reference: form.reference.trim() || undefined,
      chequeNumber: form.chequeNumber.trim() || undefined,
      chequeDate: form.chequeDate || undefined,
      lines,
    },
  };
}
