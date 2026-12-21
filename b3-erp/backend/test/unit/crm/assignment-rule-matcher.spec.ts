import {
  chooseAssignment,
  pickAssignee,
  ruleMatches,
} from '../../../src/modules/crm/services/assignment-rule-matcher';

describe('assignment rule matcher', () => {
  const lead = {
    leadSource: 'Website',
    estimatedValue: 50000,
    country: 'India',
    state: 'Kerala',
    city: 'Kochi',
    industry: 'Hospitality',
    company: 'Acme',
  };

  it('matches on source, territory and value range', () => {
    expect(
      ruleMatches(
        {
          id: 'r',
          type: 'custom',
          active: true,
          priority: 1,
          criteria: { leadSource: ['website'] },
        },
        lead,
      ),
    ).toBe(true);
    expect(
      ruleMatches(
        {
          id: 'r',
          type: 'custom',
          active: true,
          priority: 1,
          criteria: { leadSource: ['Referral'] },
        },
        lead,
      ),
    ).toBe(false);
    expect(
      ruleMatches(
        { id: 'r', type: 'custom', active: true, priority: 1, criteria: { territory: ['kerala'] } },
        lead,
      ),
    ).toBe(true);
    expect(
      ruleMatches(
        {
          id: 'r',
          type: 'custom',
          active: true,
          priority: 1,
          criteria: { valueRange: { min: 60000 } },
        },
        lead,
      ),
    ).toBe(false);
    expect(
      ruleMatches(
        {
          id: 'r',
          type: 'custom',
          active: true,
          priority: 1,
          criteria: { valueRange: { min: 10000, max: null } },
        },
        lead,
      ),
    ).toBe(true);
  });

  it('round robin cycles through assignees with capacity', () => {
    const rule = {
      id: 'r',
      type: 'round_robin',
      active: true,
      priority: 1,
      totalAssignments: 3,
      assignees: [{ name: 'A' }, { name: 'B', maxLoad: 2, currentLoad: 2 }, { name: 'C' }],
    };
    // B is full, so the pool is [A, C]; 3 % 2 = 1 -> C
    expect(pickAssignee(rule, lead)?.name).toBe('C');
  });

  it('load balanced picks the least loaded', () => {
    const rule = {
      id: 'r',
      type: 'load_balanced',
      active: true,
      priority: 1,
      assignees: [
        { name: 'A', currentLoad: 8, maxLoad: 10 },
        { name: 'B', currentLoad: 2, maxLoad: 10 },
      ],
    };
    expect(pickAssignee(rule, lead)?.name).toBe('B');
  });

  it('uses the first matching active rule by priority', () => {
    const rules = [
      { id: 'low', type: 'custom', active: true, priority: 2, assignees: [{ name: 'Second' }] },
      { id: 'off', type: 'custom', active: false, priority: 0, assignees: [{ name: 'Inactive' }] },
      {
        id: 'miss',
        type: 'custom',
        active: true,
        priority: 1,
        criteria: { industry: ['Healthcare'] },
        assignees: [{ name: 'Nope' }],
      },
    ];
    expect(chooseAssignment(rules, lead)?.assignee.name).toBe('Second');
    expect(chooseAssignment([], lead)).toBeNull();
  });
});
