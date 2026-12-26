import { paidAfter } from '../../../src/modules/finance/services/payment.service';

describe('paidAfter', () => {
  const inr = { currency: 'INR', exchangeRate: 1 };

  it('adds the allocation as it is when payment and bill share a currency', () => {
    const usd = { currency: 'USD', exchangeRate: 82 };
    const bill = { currency: 'USD', exchangeRate: 80, paidAmount: 10 };
    expect(paidAfter(usd, bill, 40, 1, 100)).toBe(50);
    expect(paidAfter(usd, bill, 10, -1, 100)).toBe(0);
  });

  it("converts at the bill's rate when they differ", () => {
    const bill = { currency: 'USD', exchangeRate: 80, paidAmount: 0 };
    expect(paidAfter(inr, bill, 2000, 1, 100)).toBe(25);
    expect(paidAfter(inr, bill, 16000, 1, 100)).toBe(200);
  });

  it('settles in full, and undoes in full, when rounding leaves a cent', () => {
    const bill = { currency: 'JPY', exchangeRate: 0.55, paidAmount: 0 };
    // 1,000.01 yen is listed as 550.01 rupees, which is 1,000.02 yen.
    expect(paidAfter(inr, bill, 550.01, 1, 1000.01)).toBe(1000.01);
    expect(paidAfter(inr, { ...bill, paidAmount: 1000.01 }, 550.01, -1, 1000.01)).toBe(0);
  });
});
