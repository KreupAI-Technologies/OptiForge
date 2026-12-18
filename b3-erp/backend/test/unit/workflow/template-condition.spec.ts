import { evaluateCondition } from '../../../src/modules/workflow/services/workflow-template.service';

describe('workflow template step conditions', () => {
  it.each([
    ['amount > 10000', { amount: 20000 }, true],
    ['amount > 10000', { amount: 10000 }, false],
    ['amount > 10000', { amount: '20000' }, true],
    ['amount > 10000', {}, false],
    ['days >= 5', { days: 5 }, true],
    ['urgency === "critical"', { urgency: 'critical' }, true],
    ["urgency == 'critical'", { urgency: 'low' }, false],
    ['urgency !== "critical"', { urgency: 'low' }, true],
    ['order.total < 100', { order: { total: 50 } }, true],
    ['amount > 1000 && region == "EU"', { amount: 2000, region: 'EU' }, true],
    ['amount > 1000 && region == "EU"', { amount: 2000, region: 'US' }, false],
    ['amount > 1000 || vip == true', { amount: 10, vip: true }, true],
    ['urgent', { urgent: true }, false],
    ['process.exit(1)', {}, false],
    ['amount > constructor', { amount: 1 }, false],
    ['constructor == "x"', {}, false],
  ])('%s with %j is %s', (condition, context, expected) => {
    expect(evaluateCondition(condition, context)).toBe(expected);
  });
});
