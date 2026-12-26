import type { OpenBill, VoucherLedger } from '@/services/books.service';
import {
  balanceLines,
  findLedger,
  ledgersFor,
  newLine,
  oldestFirst,
  settles,
  toVoucher,
  totals,
  type VoucherForm,
} from './voucher-form';

const ledger = (p: Partial<VoucherLedger>): VoucherLedger => ({
  id: p.code ?? 'x', kind: 'account', code: '', name: '', balance: 0, isCash: false, ...p,
});
const cash = ledger({ id: 'cash', code: '1011', name: 'Cash in Hand', isCash: true });
const rent = ledger({ id: 'rent', code: '6120', name: 'Office Rent' });
const alpha = ledger({ id: 'c1', kind: 'Customer', name: 'Alpha' });
const alphaSupplier = ledger({ id: 'v1', kind: 'Vendor', code: 'V1', name: 'Alpha' });
const all = [cash, rent, alpha, alphaSupplier];

const bill = (id: string, dueDate: string, pending: number): OpenBill => ({
  id, number: id, source: 'invoice', date: dueDate, dueDate, amount: pending, pending, overdueDays: 0,
});

const form = (p: Partial<VoucherForm>): VoucherForm => ({
  voucherType: 'Payment', nature: 'Regular', date: '2026-12-26', reference: '', chequeNumber: '', chequeDate: '',
  narration: 'Rent', lines: [], ...p,
});

describe('voucher form', () => {
  it('finds a ledger by label, code or a name only one ledger has', () => {
    expect(findLedger('office rent (6120)', all)).toBe(rent);
    expect(findLedger('1011', all)).toBe(cash);
    expect(findLedger('Alpha', all)).toBeNull();
    expect(findLedger('Alpha (supplier V1)', all)).toBe(alphaSupplier);
    expect(findLedger('', all)).toBeNull();
  });

  it('offers cash and bank to a contra and hides them from a journal', () => {
    expect(ledgersFor('Contra', all)).toEqual([cash]);
    expect(ledgersFor('Journal', all)).not.toContain(cash);
  });

  it('fills the empty line, then adds one, to balance', () => {
    const dr = { ...newLine('Dr'), amount: '100.10' };
    const cr = newLine('Cr');
    const filled = balanceLines([dr, cr], dr.key);
    expect(filled[1]).toMatchObject({ side: 'Cr', amount: '100.1' });
    const short = filled.map((l) => (l.key === cr.key ? { ...l, amount: '40' } : l));
    const three = balanceLines(short, cr.key);
    expect(three).toHaveLength(3);
    expect(three[2]).toMatchObject({ side: 'Cr', amount: '60.1' });
    expect(totals(three).difference).toBe(0);
  });

  it('settles the oldest bills first and stops at the amount', () => {
    expect(oldestFirst('150', [bill('b', '2026-02-01', 100), bill('a', '2026-01-01', 100)])).toEqual({ a: '100', b: '50' });
    expect(settles('Receipt', alpha)).toBe('Customer');
    expect(settles('Payment', alpha)).toBeNull();
  });

  it('builds the voucher, with bills only on the line that settles them', () => {
    const party = { ...newLine('Cr', '100'), text: 'Alpha (customer)', bills: { a: '60' } };
    const bank = { ...newLine('Dr', '100'), text: '1011' };
    const result = toVoucher(form({ voucherType: 'Receipt', lines: [party, bank, newLine('Dr')] }), all, new Map([['a', bill('a', '2026-01-01', 60)]]));
    expect(result).toEqual({
      voucher: expect.objectContaining({
        lines: [
          { partyType: 'Customer', partyId: 'c1', debit: 0, credit: 100, bills: [{ invoiceId: 'a', invoiceNumber: 'a', invoiceAmount: 60, amount: 60 }] },
          { accountId: 'cash', debit: 100, credit: 0 },
        ],
      }),
    });
  });

  it('says what is wrong', () => {
    const lines = [{ ...newLine('Dr', '100'), text: '6120' }, { ...newLine('Cr', '90'), text: '1011' }];
    expect(toVoucher(form({ lines }), all, new Map())).toEqual({ problem: 'Debits and credits differ by 10' });
    expect(toVoucher(form({ lines: [{ ...newLine('Dr', '1'), text: 'Nobody' }] }), all, new Map())).toEqual({
      problem: 'No ledger is called "Nobody"',
    });
  });
});
