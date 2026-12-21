/**
 * Evaluates a pricing rule (PricingRulesEngine model) against sample order
 * values, for the "Test rule" dialog: which conditions match and what the
 * actions do to the price.
 */
import type { PricingRule, RuleCondition } from './PricingRulesEngine';

export interface RuleTestInput {
  quantity: number;
  totalPrice: number;
  customerSegment: string;
  productCategory: string;
  orderValue: number;
  date?: string;
}

const FIELD: Record<string, (i: RuleTestInput) => unknown> = {
  quantity: (i) => i.quantity,
  total_price: (i) => i.totalPrice,
  customer_segment: (i) => i.customerSegment,
  product_category: (i) => i.productCategory,
  order_value: (i) => i.orderValue,
  date: (i) => i.date ?? new Date().toISOString().slice(0, 10),
};

const asNumber = (v: unknown) => (typeof v === 'number' ? v : parseFloat(String(v)));
const asList = (v: unknown): string[] =>
  Array.isArray(v) ? v.map(String) : String(v ?? '').split(',').map((s) => s.trim()).filter(Boolean);

export function conditionMatches(c: RuleCondition, input: RuleTestInput): boolean {
  const getter = FIELD[c.field];
  if (!getter) return false;
  const actual = getter(input);
  const lc = (v: unknown) => String(v ?? '').toLowerCase();
  switch (c.operator) {
    case 'equals':
      return Number.isFinite(asNumber(actual)) && Number.isFinite(asNumber(c.value))
        ? asNumber(actual) === asNumber(c.value)
        : lc(actual) === lc(c.value);
    case 'greater_than':
      return c.field === 'date' ? String(actual) > String(c.value) : asNumber(actual) > asNumber(c.value);
    case 'less_than':
      return c.field === 'date' ? String(actual) < String(c.value) : asNumber(actual) < asNumber(c.value);
    case 'between': {
      const [lo, hi] = Array.isArray(c.value) ? c.value : asList(c.value);
      if (c.field === 'date') return String(actual) >= String(lo) && String(actual) <= String(hi);
      return asNumber(actual) >= asNumber(lo) && asNumber(actual) <= asNumber(hi);
    }
    case 'in':
      return asList(c.value).map((v) => v.toLowerCase()).includes(lc(actual));
    case 'contains':
      return lc(actual).includes(lc(c.value));
    default:
      return false;
  }
}

/** Conditions combine left to right with each condition's AND/OR (AND by default). */
export function ruleMatches(rule: PricingRule, input: RuleTestInput): { matched: boolean; checks: Array<{ condition: RuleCondition; matched: boolean }> } {
  const checks = rule.conditions.map((condition) => ({ condition, matched: conditionMatches(condition, input) }));
  if (checks.length === 0) return { matched: true, checks };
  let matched = checks[0].matched;
  for (let i = 1; i < checks.length; i += 1) {
    const op = checks[i].condition.logicOperator ?? 'AND';
    matched = op === 'OR' ? matched || checks[i].matched : matched && checks[i].matched;
  }
  return { matched, checks };
}

/** Applies the rule's actions, in order, to the total price. */
export function applyActions(rule: PricingRule, price: number): number {
  let p = price;
  for (const a of rule.actions) {
    const v = Number(a.value) || 0;
    switch (a.type) {
      case 'set_price':
        p = v;
        break;
      case 'add_discount':
        p = p * (1 - v / 100);
        break;
      case 'multiply':
        p = p * v;
        break;
      case 'add_amount':
        p = p + v;
        break;
      case 'set_min':
        p = Math.max(p, v);
        break;
      case 'set_max':
        p = Math.min(p, v);
        break;
    }
  }
  return Math.round(p * 100) / 100;
}

export function testRule(rule: PricingRule, input: RuleTestInput) {
  const { matched, checks } = ruleMatches(rule, input);
  const finalPrice = matched ? applyActions(rule, input.totalPrice) : input.totalPrice;
  return { matched, checks, originalPrice: input.totalPrice, finalPrice, difference: Math.round((input.totalPrice - finalPrice) * 100) / 100 };
}
