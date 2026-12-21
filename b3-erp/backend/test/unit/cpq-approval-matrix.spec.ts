import {
  matchingRules,
  matrixPriority,
  outstandingSignoffs,
  requiredSignoffs,
  ruleMatches,
  ruleProblem,
} from '../../src/modules/cpq/services/approval-matrix';

const figures = (dealValue: number, discountPercent = 0, marginPercent = 30) => ({
  dealValue,
  discountPercent,
  marginPercent,
});

describe('CPQ approval matrix', () => {
  const rules = [
    {
      name: 'Discount 10-20',
      condition: {
        type: 'discount_percent',
        operator: 'between',
        value: [10, 20] as [number, number],
      },
      requiredApprovers: [{ role: 'MANAGER', count: 1 }],
      priority: 'medium',
    },
    {
      name: 'Big deal',
      condition: { type: 'deal_value', operator: 'greater_than', value: 150000 },
      requiredApprovers: [
        { role: 'EXECUTIVE', count: 1 },
        { role: 'manager', count: 2 },
      ],
      priority: 'high',
    },
    {
      name: 'Low margin (off)',
      condition: { type: 'margin_percent', operator: 'less_than', value: 50 },
      requiredApprovers: [{ role: 'CFO', count: 1 }],
      isActive: false,
    },
  ];

  it('matches on deal value, discount and margin', () => {
    expect(ruleMatches(rules[0].condition, figures(1000, 15))).toBe(true);
    expect(ruleMatches(rules[0].condition, figures(1000, 25))).toBe(false);
    expect(ruleMatches(rules[1].condition, figures(150000))).toBe(false);
    expect(ruleMatches(rules[1].condition, figures(150001))).toBe(true);
    expect(ruleMatches({ type: 'margin_percent', operator: 'equals', value: 30 }, figures(1))).toBe(
      true,
    );
  });

  it('ignores inactive rules and merges roles at the highest count', () => {
    expect(matchingRules(rules, figures(200000, 12)).map((r) => r.name)).toEqual([
      'Discount 10-20',
      'Big deal',
    ]);
    const req = requiredSignoffs(rules, figures(200000, 12));
    expect(req).toEqual([
      { role: 'MANAGER', count: 2, rules: ['Discount 10-20', 'Big deal'] },
      { role: 'EXECUTIVE', count: 1, rules: ['Big deal'] },
    ]);
    expect(requiredSignoffs(rules, figures(5000, 2))).toEqual([]);
    expect(matrixPriority(matchingRules(rules, figures(200000, 12)))).toBe('high');
  });

  it('counts different people per role', () => {
    const req = requiredSignoffs(rules, figures(200000, 12));
    const once = [{ role: 'manager', by: 'ann', at: 'x' }];
    expect(outstandingSignoffs(req, once)).toEqual([
      { role: 'MANAGER', count: 1, rules: ['Discount 10-20', 'Big deal'] },
      { role: 'EXECUTIVE', count: 1, rules: ['Big deal'] },
    ]);
    const sameTwice = [...once, { role: 'MANAGER', by: 'ann', at: 'y' }];
    expect(outstandingSignoffs(req, sameTwice)).toHaveLength(2);
    const all = [
      ...once,
      { role: 'MANAGER', by: 'bob', at: 'y' },
      { role: 'EXECUTIVE', by: 'cy', at: 'z' },
    ];
    expect(outstandingSignoffs(req, all)).toEqual([]);
  });

  it('refuses rules it cannot enforce', () => {
    expect(ruleProblem(rules[0])).toBeNull();
    expect(
      ruleProblem({
        ...rules[0],
        condition: { type: 'custom_field', operator: 'equals', value: 1 },
      }),
    ).toMatch(/deal value/);
    expect(
      ruleProblem({
        ...rules[0],
        condition: { type: 'deal_value', operator: 'between', value: 5 },
      }),
    ).toMatch(/lower and an upper/);
    expect(
      ruleProblem({
        ...rules[0],
        condition: { type: 'deal_value', operator: 'between', value: [9, 2] },
      }),
    ).toMatch(/above/);
    expect(ruleProblem({ ...rules[0], requiredApprovers: [] })).toMatch(/approver role/);
    expect(ruleProblem({ ...rules[0], requiredApprovers: [{ role: 'A', count: 0 }] })).toMatch(
      /at least 1/,
    );
    expect(
      ruleProblem({
        ...rules[0],
        requiredApprovers: [
          { role: 'A', count: 1 },
          { role: 'a', count: 1 },
        ],
      }),
    ).toMatch(/once/);
  });
});
