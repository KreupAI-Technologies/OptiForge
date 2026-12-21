import {
  AUTOMATION_EVENTS,
  actionText,
  conditionsFromLegacy,
  splitAddresses,
  conditionHolds,
  conditionsHold,
  render,
  ruleProblems,
  ruleStats,
  valueAt,
} from '../../../src/modules/workflow/services/automation-engine';
import { RAISED_EVENTS } from '../../../src/modules/workflow/services/raised-events';

describe('workflow automation engine', () => {
  const payload = {
    orderNumber: 'SO-7',
    totalAmount: 1200,
    customer: { name: 'Acme Foods' },
    status: 'Confirmed',
  };

  it('offers only events business code raises, once each, labelled', () => {
    expect(AUTOMATION_EVENTS).toHaveLength(new Set(RAISED_EVENTS.map((e) => e.value)).size);
    expect(AUTOMATION_EVENTS.find((e) => e.type === 'purchase_order.sent')).toMatchObject({
      area: 'Purchase order',
      label: 'Purchase order sent',
    });
    expect(AUTOMATION_EVENTS.find((e) => e.type === 'order.created')).toMatchObject({
      area: 'Order',
      label: 'Order created',
    });
  });

  it('reads dot paths', () => {
    expect(valueAt(payload, 'customer.name')).toBe('Acme Foods');
    expect(valueAt(payload, 'customer.missing.x')).toBeUndefined();
  });

  it('compares text case-insensitively and numbers numerically', () => {
    expect(
      conditionHolds({ field: 'status', operator: 'equals', value: 'confirmed' }, payload),
    ).toBe(true);
    expect(
      conditionHolds({ field: 'status', operator: 'not_equals', value: 'Confirmed' }, payload),
    ).toBe(false);
    expect(
      conditionHolds({ field: 'customer.name', operator: 'contains', value: 'acme' }, payload),
    ).toBe(true);
    expect(
      conditionHolds({ field: 'totalAmount', operator: 'greater_than', value: '1000' }, payload),
    ).toBe(true);
    expect(
      conditionHolds({ field: 'totalAmount', operator: 'less_than', value: '1000' }, payload),
    ).toBe(false);
    expect(
      conditionHolds({ field: 'customer.name', operator: 'greater_than', value: '5' }, payload),
    ).toBe(false);
    expect(
      conditionHolds({ field: 'totalAmount', operator: 'at_least', value: '1200' }, payload),
    ).toBe(true);
    expect(
      conditionHolds({ field: 'totalAmount', operator: 'at_most', value: '1199' }, payload),
    ).toBe(false);
    expect(conditionHolds({ field: 'customer.name', operator: 'is_set', value: '' }, payload)).toBe(
      true,
    );
    expect(conditionHolds({ field: 'missing', operator: 'is_set', value: '' }, payload)).toBe(
      false,
    );
  });

  it('needs every condition; none always holds', () => {
    expect(conditionsHold([], payload)).toBe(true);
    expect(conditionsHold(undefined, payload)).toBe(true);
    expect(
      conditionsHold(
        [
          { field: 'status', operator: 'equals', value: 'Confirmed' },
          { field: 'totalAmount', operator: 'greater_than', value: '5000' },
        ],
        payload,
      ),
    ).toBe(false);
  });

  it('fills placeholders from the event', () => {
    expect(render('Order {{orderNumber}} for {{ customer.name }} ({{missing}})', payload)).toBe(
      'Order SO-7 for Acme Foods ()',
    );
  });

  it('explains what stops a rule from running', () => {
    expect(ruleProblems({})).toEqual(
      expect.arrayContaining([
        'Give the rule a name',
        'Choose when the rule runs: on an event or manually',
        'Add at least one action',
      ]),
    );
    expect(
      ruleProblems({ name: 'x', trigger: 'event', triggerDetails: 'nope', actions: [] }),
    ).toContain('Choose the event that starts the rule');
    expect(
      ruleProblems({
        name: 'x',
        trigger: 'manual',
        actions: [{ type: 'fax', roles: [], title: '', message: '' }],
      }),
    ).toEqual([
      'Action 1: choose notification, email or SMS',
      'Action 1: choose who receives it',
      'Action 1: add a title or subject',
      'Action 1: add a message',
    ]);
    expect(
      ruleProblems({
        name: 'Big orders',
        trigger: 'event',
        triggerDetails: 'order.created',
        conditions: [{ field: 'totalAmount', operator: 'greater_than', value: '1000' }],
        actions: [
          { type: 'notify', roles: ['SALES_HEAD'], title: 'Big order', message: '{{orderNumber}}' },
        ],
      }),
    ).toEqual([]);
  });

  it('splits typed addresses and refuses the rest', () => {
    expect(splitAddresses(['A@x.com', '+91 98765 43210', 'bob', 'a@x.com'])).toEqual({
      emails: ['a@x.com'],
      phones: ['+919876543210'],
      invalid: ['bob'],
    });
    expect(
      ruleProblems({
        name: 'x',
        trigger: 'manual',
        actions: [{ type: 'notify', to: ['a@x.com'], title: 't', message: 'm' }],
      }),
    ).toEqual(['Action 1: in-app notifications go to users and roles, not addresses']);
    expect(
      ruleProblems({
        name: 'x',
        trigger: 'manual',
        actions: [{ type: 'email', to: ['nope'], title: 't', includeDetails: true }],
      }),
    ).toEqual(['Action 1: not an email or phone number: nope']);
  });

  it('builds the message, with the event fields when asked', () => {
    const a = {
      type: 'email' as const,
      title: 'Order {{orderNumber}}',
      message: 'Check it',
      includeDetails: true,
    };
    expect(actionText(a, payload)).toEqual({
      title: 'Order SO-7',
      text: 'Check it\nOrder Number: SO-7\nTotal Amount: 1200\nStatus: Confirmed',
    });
  });

  it('reads conditions the old notification rules stored', () => {
    expect(conditionsFromLegacy({ field: 'amount', operator: 'gte', value: 5 })).toEqual([
      { field: 'amount', operator: 'at_least', value: '5' },
    ]);
    expect(
      conditionsFromLegacy({
        all: [
          { field: 'a', operator: 'exists' },
          { field: 'b', operator: '!=', value: 'x' },
        ],
      }),
    ).toEqual([
      { field: 'a', operator: 'is_set', value: '' },
      { field: 'b', operator: 'not_equals', value: 'x' },
    ]);
    expect(conditionsFromLegacy({ status: 'Open' })).toEqual([
      { field: 'status', operator: 'equals', value: 'Open' },
    ]);
    expect(conditionsFromLegacy(null)).toEqual([]);
  });

  it('derives counters from runs', () => {
    expect(ruleStats({ total: 0, completed: 0, avgMs: null })).toEqual({
      successRate: 0,
      avgExecutionTime: null,
    });
    expect(ruleStats({ total: 3, completed: 2, avgMs: 40.4 })).toEqual({
      successRate: 66.67,
      avgExecutionTime: '40 ms',
    });
    expect(ruleStats({ total: 1, completed: 1, avgMs: 2500 }).avgExecutionTime).toBe('2.5 s');
  });
});
