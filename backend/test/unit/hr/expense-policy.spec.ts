import {
  findCategory,
  matchRule,
  orderedLevels,
  policyViolations,
  ruleProblems,
  PolicyCategory,
  PolicyRule,
} from '../../../src/modules/hr/expenses/expense-policy';

const travel: PolicyCategory = {
  name: 'Travel',
  isActive: true,
  maxAmount: '5000.00',
  requiresReceipt: true,
  receiptThreshold: '500.00',
  submissionWindowDays: 30,
};

const rule = (over: Partial<PolicyRule>): PolicyRule => ({
  id: 'r',
  name: 'r',
  category: null,
  minAmount: 0,
  maxAmount: null,
  levels: [{ level: 1, role: 'MANAGER' }],
  requireJustification: false,
  isActive: true,
  ...over,
});

describe('expense policy', () => {
  it('finds a category case-insensitively', () => {
    expect(findCategory([travel], ' travel ')).toBe(travel);
    expect(findCategory([travel], 'Meals')).toBeUndefined();
  });

  it('lets a claim with no configured category through', () => {
    expect(policyViolations({ amount: 99999 }, undefined, '2026-12-19')).toEqual([]);
  });

  it('checks cap, receipt threshold, window and active flag', () => {
    expect(policyViolations({ amount: 400, billDate: '2026-12-01' }, travel, '2026-12-19')).toEqual(
      [],
    );
    expect(policyViolations({ amount: 600, receiptAttached: true }, travel, '2026-12-19')).toEqual(
      [],
    );
    expect(policyViolations({ amount: 600, documentsCount: 1 }, travel, '2026-12-19')).toEqual([]);
    const v = policyViolations(
      { amount: 6000, billDate: '2026-10-01' },
      { ...travel, isActive: false },
      '2026-12-19',
    );
    expect(v).toHaveLength(4);
    expect(v.join(' ')).toMatch(/no longer in use/);
    expect(v.join(' ')).toMatch(/capped at 5000.00/);
    expect(v.join(' ')).toMatch(/above 500.00 need a receipt/);
    expect(v.join(' ')).toMatch(/within 30 days/);
  });

  it('needs a receipt on every claim when there is no threshold', () => {
    expect(
      policyViolations({ amount: 1 }, { ...travel, receiptThreshold: null }, '2026-12-19'),
    ).toEqual(['Travel claims need a receipt']);
  });

  it('prefers the category rule, then the narrowest band', () => {
    const any = rule({ id: 'any' });
    const big = rule({ id: 'big', minAmount: 10000 });
    const tr = rule({ id: 'tr', category: 'travel', maxAmount: 20000 });
    const off = rule({ id: 'off', category: 'Travel', isActive: false });
    expect(matchRule([any, big, tr, off], 'Travel', 15000)?.id).toBe('tr');
    expect(matchRule([any, big, tr], 'Meals', 15000)?.id).toBe('big');
    expect(matchRule([any, big, tr], 'Meals', 50)?.id).toBe('any');
    expect(matchRule([big], 'Meals', 50)).toBeUndefined();
  });

  it('orders and renumbers levels and validates rules', () => {
    expect(
      orderedLevels(
        rule({
          levels: [
            { level: 5, role: 'CFO' },
            { level: 2, role: ' MANAGER ' },
            { level: 3, role: '' },
          ],
        }),
      ),
    ).toEqual([
      { level: 1, role: 'MANAGER' },
      { level: 2, role: 'CFO' },
    ]);
    expect(ruleProblems({ name: 'x', minAmount: 10, maxAmount: 5, levels: [] })).toEqual([
      'The maximum amount is below the minimum',
      'Add at least one approval level with a role',
    ]);
  });
});
