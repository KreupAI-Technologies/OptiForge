import { inCompanyCurrency } from '../../../src/modules/finance/posting/company-currency-lines';

describe('inCompanyCurrency', () => {
  it('leaves lines in the company currency alone', () => {
    const lines = [{ debit: 1 }, { credit: 1 }];
    expect(inCompanyCurrency(lines, 1)).toBe(lines);
  });

  it('converts every line and keeps the entry balanced without touching the party', () => {
    const out = inCompanyCurrency(
      [
        { debit: 0.03, partyId: 'p' },
        { credit: 0.01 },
        { credit: 0.01 },
        { credit: 0.01 },
        { debit: 0 },
      ],
      0.55,
    );
    // 0.0165 rounds to 0.02 for the party and 0.0055 to 0.01 for each other line.
    expect(out[0]).toMatchObject({ debit: 0.02, credit: 0 });
    const net = out.reduce((s, l) => s + (l.debit ?? 0) - (l.credit ?? 0), 0);
    expect(Math.round(net * 100)).toBe(0);
    expect(inCompanyCurrency([{ debit: 100 }, { credit: 100 }], 80)[0].debit).toBe(8000);
  });
});
