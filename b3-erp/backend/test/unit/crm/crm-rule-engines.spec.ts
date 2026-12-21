import { testCondition } from '../../../src/modules/crm/engines/rule-conditions';
import {
  DEFAULT_SCORING_RULES,
  activityFacts,
  ratingFor,
  recommendedActions,
  scoreLead,
} from '../../../src/modules/crm/engines/lead-scoring.engine';
import {
  evaluateConditions,
  fillTemplate,
  triggerFires,
} from '../../../src/modules/crm/engines/workflow-rule.engine';
import { memberPerformance, teamSummary } from '../../../src/modules/crm/engines/sales-performance';

describe('rule conditions', () => {
  it('compares text case-insensitively, numbers numerically and arrays by length', () => {
    expect(testCondition('Referral', 'equals', 'referral')).toBe(true);
    expect(testCondition('5000', 'greater_than', '1000')).toBe(true);
    expect(testCondition(['a', 'b'], 'greater_or_equal', '2')).toBe(true);
    expect(testCondition(['Kitchen', 'Bakery'], 'contains', 'bakery')).toBe(true);
    expect(testCondition('Web', 'in', 'Web, Events')).toBe(true);
    expect(testCondition('', 'is_empty', null)).toBe(true);
    expect(testCondition(undefined, 'greater_than', '1')).toBe(false);
  });
});

describe('lead scoring engine', () => {
  const none = activityFacts([]);

  it('adds the points of matching rules and clamps to 0..100', () => {
    const result = scoreLead(
      { email: 'a@b.c', phone: '1', leadSource: 'Referral', rating: 'hot' },
      none,
      DEFAULT_SCORING_RULES,
    );
    // email 10 + phone 10 + referral 15 + hot 20
    expect(result.score).toBe(55);
    expect(result.matched.map((m) => m.name)).toEqual(
      expect.arrayContaining(['Has email', 'Referral source']),
    );
    expect(result.factors.source).toBeGreaterThan(0);
    expect(
      scoreLead({}, none, [
        { name: 'neg', category: 'behavior', field: 'email', operator: 'is_empty', points: -50 },
      ]).score,
    ).toBe(0);
  });

  it('reads activity facts and ignores inactive rules', () => {
    const facts = activityFacts([
      { type: 'meeting', createdAt: new Date() },
      { type: 'call', createdAt: new Date() },
    ]);
    expect(facts.meetings).toBe(1);
    expect(facts.daysSinceLastActivity).toBe(0);
    const rules = [
      {
        name: 'met',
        category: 'engagement',
        field: 'activity.meetings',
        operator: 'greater_or_equal',
        value: '1',
        points: 30,
      },
      {
        name: 'off',
        category: 'engagement',
        field: 'activity.calls',
        operator: 'greater_or_equal',
        value: '1',
        points: 30,
        isActive: false,
      },
    ];
    expect(scoreLead({}, facts, rules).score).toBe(30);
  });

  it('rates and recommends from the lead data', () => {
    expect(ratingFor(75)).toBe('hot');
    expect(ratingFor(40)).toBe('warm');
    expect(ratingFor(10)).toBe('cold');
    expect(recommendedActions({ status: 'new' }, none, 10)).toEqual(
      expect.arrayContaining(['Capture an email address', 'Make first contact with a call']),
    );
  });
});

describe('workflow rule engine', () => {
  it('fires triggers for matching events', () => {
    const rule = (type: string, config?: any) => ({
      name: 'r',
      status: 'active',
      trigger: { type, config },
      conditions: [],
      actions: [],
    });
    expect(triggerFires(rule('record_created'), 'record_created')).toBe(true);
    expect(triggerFires(rule('record_created'), 'record_updated')).toBe(false);
    expect(
      triggerFires(rule('field_changed', { field: 'status' }), 'record_updated', ['status']),
    ).toBe(true);
    expect(
      triggerFires(rule('field_changed', { field: 'status' }), 'record_updated', ['phone']),
    ).toBe(false);
  });

  it('joins conditions left to right with AND / OR', () => {
    const lead = { status: 'new', estimatedValue: 5000 };
    expect(evaluateConditions(lead, []).passed).toBe(true);
    expect(
      evaluateConditions(lead, [
        { field: 'status', operator: 'equals', value: 'won' },
        { field: 'estimatedValue', operator: 'greater_than', value: '1000', logicOperator: 'OR' },
      ]).passed,
    ).toBe(true);
    expect(
      evaluateConditions(lead, [
        { field: 'status', operator: 'equals', value: 'new' },
        { field: 'estimatedValue', operator: 'greater_than', value: '10000' },
      ]).passed,
    ).toBe(false);
  });

  it('fills {{field}} templates', () => {
    expect(
      fillTemplate('Call {{firstName}} at {{company}}', { firstName: 'Asha', company: 'Acme' }),
    ).toBe('Call Asha at Acme');
  });
});

describe('sales performance', () => {
  it('computes a member’s numbers from their leads and activities', () => {
    const leads = [
      {
        assignedTo: 'asha@x.com',
        status: 'won',
        estimatedValue: 1000,
        createdAt: '2026-01-01',
        updatedAt: '2026-01-11',
      },
      { assignedTo: 'Asha', status: 'lost', estimatedValue: 500 },
      { assignedTo: 'asha@x.com', status: 'qualified', estimatedValue: 2000 },
      { assignedTo: 'someone', status: 'won', estimatedValue: 9999 },
    ];
    const p = memberPerformance({ name: 'Asha', email: 'asha@x.com', quota: 4000 }, leads, [
      { assignedTo: 'asha', type: 'call' },
    ]);
    expect(p).toMatchObject({
      dealsWon: 1,
      revenue: 1000,
      quotaAttainment: 25,
      activePipeline: 1,
      pipelineValue: 2000,
      winRate: 50,
      salesCycle: 10,
    });
    expect(p.activities.calls).toBe(1);
    expect(teamSummary([{ performance: p }])).toMatchObject({
      members: 1,
      totalRevenue: 1000,
      totalQuota: 4000,
      wonDeals: 1,
    });
  });
});
