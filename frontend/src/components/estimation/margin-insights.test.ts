import { byCustomer, marginRow, totals } from './margin-insights';

const p = (o: Record<string, unknown>) =>
  ({ id: 'x', pricingNumber: 'PRC-1', title: 'T', status: 'draft', baseCost: 1000, markupAmount: 200, discountAmount: 50, targetMarginPercentage: 0, ...o }) as any;

describe('margin insights', () => {
  it('computes margin on cost after discount', () => {
    const r = marginRow(p({}));
    expect(r.margin).toBe(150);
    expect(r.price).toBe(1150);
    expect(r.marginPercent).toBe(15);
    expect(r.health).toBe('no-target');
  });

  it('compares with the quote target', () => {
    expect(marginRow(p({ targetMarginPercentage: 15 })).health).toBe('healthy');
    expect(marginRow(p({ targetMarginPercentage: 16 })).health).toBe('below-target');
    expect(marginRow(p({ targetMarginPercentage: 20 })).health).toBe('at-risk');
  });

  it('weights customer margin by cost', () => {
    const rows = [marginRow(p({ customerName: 'A' })), marginRow(p({ customerName: 'A', baseCost: 3000, markupAmount: 300, discountAmount: 0 }))];
    const [a] = byCustomer(rows);
    expect(a.quotes).toBe(2);
    expect(a.marginPercent).toBeCloseTo((450 / 4000) * 100);
    expect(totals(rows).margin).toBe(450);
  });
});
