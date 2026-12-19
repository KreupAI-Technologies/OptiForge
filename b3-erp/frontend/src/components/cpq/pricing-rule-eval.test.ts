import { applyActions, conditionMatches, testRule } from './pricing-rule-eval';
import type { PricingRule } from './PricingRulesEngine';

const input = { quantity: 120, totalPrice: 10000, customerSegment: 'Enterprise', productCategory: 'Kitchen', orderValue: 10000, date: '2026-12-19' };

const rule = (over: Partial<PricingRule>): PricingRule => ({
  id: 'r1', name: 'Volume', description: '', priority: 1, isActive: true,
  conditions: [], actions: [], ...over,
} as unknown as PricingRule);

describe('pricing rule evaluation', () => {
  it('matches conditions by operator', () => {
    expect(conditionMatches({ field: 'quantity', operator: 'greater_than', value: 100 } as any, input)).toBe(true);
    expect(conditionMatches({ field: 'customer_segment', operator: 'in', value: 'smb, enterprise' } as any, input)).toBe(true);
    expect(conditionMatches({ field: 'date', operator: 'between', value: ['2026-12-01', '2026-12-31'] } as any, input)).toBe(true);
    expect(conditionMatches({ field: 'unknown', operator: 'equals', value: 1 } as any, input)).toBe(false);
  });

  it('applies actions in order', () => {
    const r = rule({ actions: [{ type: 'add_discount', value: 10 }, { type: 'set_min', value: 9500 }] as any });
    expect(applyActions(r, 10000)).toBe(9500);
  });

  it('leaves the price alone when the rule does not match', () => {
    const r = rule({
      conditions: [
        { field: 'quantity', operator: 'greater_than', value: 500 },
        { field: 'product_category', operator: 'equals', value: 'Kitchen', logicOperator: 'AND' },
      ] as any,
      actions: [{ type: 'add_discount', value: 10 }] as any,
    });
    expect(testRule(r, input)).toMatchObject({ matched: false, finalPrice: 10000, difference: 0 });
    const orRule = rule({ ...r, conditions: [r.conditions[0], { ...r.conditions[1], logicOperator: 'OR' }] as any });
    expect(testRule(orRule, input)).toMatchObject({ matched: true, finalPrice: 9000, difference: 1000 });
  });
});
