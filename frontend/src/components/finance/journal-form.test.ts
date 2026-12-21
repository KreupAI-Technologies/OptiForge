import { joinJournalNotes, journalLinesFromApi, journalLinesToApi, openPeriodFor, splitJournalNotes } from './journal-form';
import { toLedgerAccount } from '@/services/finance.service';

describe('journal form', () => {
  const accounts = [
    { id: 'a1', code: '1100', name: 'Cash' },
    { id: 'a2', code: '4000', name: 'Sales' },
  ];

  it('maps API lines to screen lines and back', () => {
    const lines = journalLinesFromApi(
      [
        { id: 'l2', lineNumber: 2, accountId: 'a2', debitAmount: '0.00', creditAmount: '100.00' },
        { id: 'l1', lineNumber: 1, accountId: 'a1', accountCode: '1100', accountName: 'Cash', debitAmount: '100.00', creditAmount: '0.00' },
      ],
      accounts,
    );
    expect(lines.map((l) => [l.accountCode, l.accountName, l.debitAmount, l.creditAmount])).toEqual([
      ['1100', 'Cash', 100, 0],
      ['4000', 'Sales', 0, 100],
    ]);
    expect(journalLinesToApi(lines, accounts, 'Cash sale')).toEqual([
      { lineNumber: 1, accountId: 'a1', description: 'Cash sale', debitAmount: 100, creditAmount: 0, costCenter: undefined },
      { lineNumber: 2, accountId: 'a2', description: 'Cash sale', debitAmount: 0, creditAmount: 100, costCenter: undefined },
    ]);
  });

  it('refuses a line without a chart account', () => {
    expect(() =>
      journalLinesToApi([{ id: 'x', lineNumber: 1, accountCode: '', accountName: '', description: '', debitAmount: 1, creditAmount: 0 }], accounts, 'd'),
    ).toThrow('Line 1 needs an account');
  });

  it('keeps the source document inside notes', () => {
    const joined = joinJournalNotes('Year-end accrual', 'INV-7');
    expect(joined).toBe('Year-end accrual\nSource document: INV-7');
    expect(splitJournalNotes(joined)).toEqual({ notes: 'Year-end accrual', sourceDocument: 'INV-7' });
    expect(joinJournalNotes(' ', '')).toBeUndefined();
  });

  it('finds the open period covering a date', () => {
    const periods = [
      { id: 'p1', status: 'Closed', startDate: '2026-11-01', endDate: '2026-11-30' },
      { id: 'p2', status: 'Open', startDate: '2026-12-01T00:00:00Z', endDate: '2026-12-31' },
    ];
    expect(openPeriodFor(periods, '2026-12-19')?.id).toBe('p2');
    expect(openPeriodFor(periods, '2026-11-19')).toBeUndefined();
  });
});

describe('toLedgerAccount', () => {
  it('adds the screen aliases to an API chart row', () => {
    const a = toLedgerAccount({
      id: 'a1',
      accountCode: '1100',
      accountName: 'Bank - HDFC',
      accountType: 'Asset',
      accountSubType: 'Bank',
      currentBalance: '2500.50',
      parentAccountId: 'p',
      isActive: false,
      requiresReconciliation: true,
    });
    expect(a).toMatchObject({
      code: '1100',
      name: 'Bank - HDFC',
      type: 'Asset',
      balance: 2500.5,
      parentId: 'p',
      isBankAccount: true,
      isReconcilable: true,
      status: 'INACTIVE',
      accountCode: '1100',
    });
    expect(toLedgerAccount({ accountType: 'Income' }).type).toBe('Income');
  });
});
