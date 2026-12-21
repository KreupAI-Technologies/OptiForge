import { laborCost } from '../../../src/modules/project-management/services/labor-cost';

describe('laborCost', () => {
  const logs = [
    { userId: 'u1', hours: 8 },
    { userId: 'u2', hours: 4 },
    { userId: 'u3', hours: 2 },
  ];

  it("prices hours at the person's project rate, else the default", () => {
    expect(
      laborCost(
        logs,
        new Map([
          ['u1', 600],
          ['u2', 450],
        ]),
        300,
      ),
    ).toEqual({ cost: 8 * 600 + 4 * 450 + 2 * 300, unpricedHours: 0 });
  });

  it('counts hours with no rate as unpriced instead of inventing one', () => {
    expect(laborCost(logs, new Map([['u1', 600]]), 0)).toEqual({ cost: 4800, unpricedHours: 6 });
  });
});
