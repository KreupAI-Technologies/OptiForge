import {
  AUTOMATION_EVENTS,
  conditionHolds,
  conditionsHold,
  render,
  ruleProblems,
  ruleStats,
  valueAt,
} from '../../../src/modules/workflow/services/automation-engine';
import { WorkflowEventType } from '../../../src/modules/workflow/events/event-types';

describe('workflow automation engine', () => {
  const payload = { orderNumber: 'SO-7', totalAmount: 1200, customer: { name: 'Acme Foods' }, status: 'Confirmed' };

  it('lists every workflow event once, labelled', () => {
    expect(AUTOMATION_EVENTS).toHaveLength(new Set(Object.values(WorkflowEventType)).size);
    expect(AUTOMATION_EVENTS.find((e) => e.type === 'order.created')).toMatchObject({ area: 'Order', label: 'Order created' });
  });

  it('reads dot paths', () => {
    expect(valueAt(payload, 'customer.name')).toBe('Acme Foods');
    expect(valueAt(payload, 'customer.missing.x')).toBeUndefined();
  });

  it('compares text case-insensitively and numbers numerically', () => {
    expect(conditionHolds({ field: 'status', operator: 'equals', value: 'confirmed' }, payload)).toBe(true);
    expect(conditionHolds({ field: 'status', operator: 'not_equals', value: 'Confirmed' }, payload)).toBe(false);
    expect(conditionHolds({ field: 'customer.name', operator: 'contains', value: 'acme' }, payload)).toBe(true);
    expect(conditionHolds({ field: 'totalAmount', operator: 'greater_than', value: '1000' }, payload)).toBe(true);
    expect(conditionHolds({ field: 'totalAmount', operator: 'less_than', value: '1000' }, payload)).toBe(false);
    expect(conditionHolds({ field: 'customer.name', operator: 'greater_than', value: '5' }, payload)).toBe(false);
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
    expect(render('Order {{orderNumber}} for {{ customer.name }} ({{missing}})', payload)).toBe('Order SO-7 for Acme Foods ()');
  });

  it('explains what stops a rule from running', () => {
    expect(ruleProblems({})).toEqual(
      expect.arrayContaining(['Give the rule a name', 'Choose when the rule runs: on an event or manually', 'Add at least one action']),
    );
    expect(ruleProblems({ name: 'x', trigger: 'event', triggerDetails: 'nope', actions: [] })).toContain('Choose the event that starts the rule');
    expect(
      ruleProblems({ name: 'x', trigger: 'manual', actions: [{ type: 'sms', roles: [], title: '', message: '' }] }),
    ).toEqual([
      'Action 1: choose notify or email',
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
        actions: [{ type: 'notify', roles: ['SALES_HEAD'], title: 'Big order', message: '{{orderNumber}}' }],
      }),
    ).toEqual([]);
  });

  it('derives counters from runs', () => {
    expect(ruleStats({ total: 0, completed: 0, avgMs: null })).toEqual({ successRate: 0, avgExecutionTime: null });
    expect(ruleStats({ total: 3, completed: 2, avgMs: 40.4 })).toEqual({ successRate: 66.67, avgExecutionTime: '40 ms' });
    expect(ruleStats({ total: 1, completed: 1, avgMs: 2500 }).avgExecutionTime).toBe('2.5 s');
  });
});
