import {
  daysBetween,
  groupPath,
  groupRows,
  monthRows,
  partyBills,
} from '../../../src/modules/finance/books/books';
import { voucherTypeOf } from '../../../src/modules/finance/books/voucher-types';
import { voucherProblem } from '../../../src/modules/finance/books/voucher.service';

const account = (id: string, parentId: string | null = null) => ({
  id,
  code: id,
  name: `Account ${id}`,
  type: 'Asset',
  parentId,
});

describe('group summary', () => {
  const accounts = [account('1'), account('11', '1'), account('111', '11'), account('112', '11')];
  const figures = new Map([
    ['111', { opening: 100, debit: 50.1, credit: 20 }],
    ['112', { opening: -30, debit: 0, credit: 10.05 }],
  ]);

  it('adds up everything under a group', () => {
    expect(groupRows(accounts, figures)).toEqual([
      expect.objectContaining({
        id: '1',
        isGroup: true,
        opening: 70,
        debit: 50.1,
        credit: 30.05,
        closing: 90.05,
      }),
    ]);
    expect(groupRows(accounts, figures, '11').map((r) => [r.id, r.isGroup, r.closing])).toEqual([
      ['111', false, 130.1],
      ['112', false, -40.05],
    ]);
  });

  it('keeps what was posted straight to a group as a row of its own', () => {
    const direct = new Map([...figures, ['11', { opening: 0, debit: 5, credit: 0 }]] as const);
    expect(groupRows(accounts, direct, '11').map((r) => r.id)).toEqual(['11', '111', '112']);
    expect(groupRows(accounts, direct)[0].debit).toBe(55.1);
  });

  it('names the path down to an account', () => {
    expect(groupPath(accounts, '111').map((a) => a.id)).toEqual(['1', '11', '111']);
    expect(groupPath(accounts, null)).toEqual([]);
  });
});

describe('ledger months', () => {
  it('carries the balance over quiet months and the turn of the year', () => {
    const moved = new Map([
      ['2026-12', { debit: 10, credit: 0 }],
      ['2027-02', { debit: 0, credit: 4 }],
    ]);
    expect(
      monthRows(1, moved, '2026-11-15', '2027-02-01').map((m) => [m.month, m.closing]),
    ).toEqual([
      ['2026-11', 1],
      ['2026-12', 11],
      ['2027-01', 11],
      ['2027-02', 7],
    ]);
  });
});

describe('bills outstanding', () => {
  const bill = (id: string, partyId: string, pending: number, overdueDays: number) => ({
    id,
    number: id,
    source: 'invoice' as const,
    partyId,
    partyName: partyId,
    date: '2026-01-01',
    dueDate: '2026-02-01',
    amount: pending,
    pending,
    overdueDays,
  });

  it('puts what the bills do not explain on account', () => {
    const parties = partyBills(
      [bill('a', 'p', 100, 5), bill('b', 'p', 40, 0)],
      [
        { partyId: 'p', partyName: 'P', balance: 110 },
        { partyId: 'q', partyName: 'Q', balance: -20 },
        { partyId: 'r', partyName: 'R', balance: 0 },
      ],
    );
    expect(parties.map((p) => [p.partyId, p.pending, p.overdue, p.onAccount])).toEqual([
      ['p', 140, 100, -30],
      ['q', 0, 0, -20],
    ]);
  });

  it('counts days overdue, never below zero', () => {
    expect(daysBetween('2026-02-27', '2026-03-02')).toBe(3);
    expect(daysBetween('2026-03-02', '2026-02-27')).toBe(0);
  });
});

describe('voucher rules', () => {
  const dr = (debit: number, isCash = false) => ({ debit, credit: 0, isCash });
  const cr = (credit: number, isCash = false) => ({ debit: 0, credit, isCash });

  it.each([
    ['Contra', [dr(10, true), cr(10, true)]],
    ['Payment', [dr(10), cr(10, true)]],
    ['Payment', [dr(10), cr(9, true), cr(1)]],
    ['Receipt', [dr(10, true), cr(10)]],
    ['Journal', [dr(0.1), dr(0.2), cr(0.3)]],
  ] as const)('accepts a %s with the right ledgers', (type, lines) => {
    expect(voucherProblem(type, [...lines])).toBeNull();
  });

  it.each([
    ['Contra', [dr(10), cr(10, true)], /cash and bank/],
    ['Payment', [dr(10, true), cr(10)], /made from/],
    ['Payment', [dr(10, true), cr(10, true)], /contra/],
    ['Receipt', [dr(10), cr(10, true)], /go into/],
    ['Receipt', [dr(10, true), cr(10, true)], /contra/],
    ['Journal', [dr(10), cr(10, true)], /does not touch/],
    ['Journal', [dr(10), cr(9.99)], /must be equal/],
    ['Journal', [dr(10)], /two lines/],
    ['Journal', [dr(10), cr(10), dr(0)], /one side/],
    ['Journal', [dr(-10), cr(-10)], /negative/],
  ] as const)('refuses a %s that breaks its rule', (type, lines, reason) => {
    expect(voucherProblem(type, [...lines])).toMatch(reason);
  });

  it('reads the type of older entries from their document', () => {
    expect(voucherTypeOf({ voucherType: 'Contra', sourceType: 'Purchase Invoice' })).toBe('Contra');
    expect(voucherTypeOf({ sourceType: 'Purchase Invoice' })).toBe('Purchase');
    expect(voucherTypeOf({ sourceType: null })).toBe('Journal');
  });
});
