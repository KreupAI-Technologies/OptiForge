import { pettyCashBalance } from '../../../src/modules/accounts/services/petty-cash.service';

describe('petty cash balance', () => {
  it('adds replenishments and subtracts spending', () => {
    expect(
      pettyCashBalance([
        { category: 'Replenishment', amount: 1000 },
        { category: 'Postage', amount: 250 },
        { category: 'replenishment', amount: 500 },
        { category: null as unknown as string, amount: 100.5 },
      ]),
    ).toBe(1149.5);
    expect(pettyCashBalance([])).toBe(0);
  });
});
