import { conditionInput, conditionsFrom, eventLabel, groupEventTypes, inScope, splitRecipients, testSummary } from './notification-rules';

describe('notification rule helpers', () => {
  it('scopes events to a screen', () => {
    expect(inScope('purchase_order.created', 'procurement')).toBe(true);
    expect(inScope('payment.received', 'procurement')).toBe(false);
    expect(inScope('payment.overdue', 'finance')).toBe(true);
    expect(inScope('anything')).toBe(true);
  });

  it('labels and groups events', () => {
    expect(eventLabel('workflow.order.ready-for-shipment')).toBe('Order ready for shipment');
    const groups = groupEventTypes([{ value: 'invoice.created', group: 'invoice' }, { value: 'payment.received', group: 'payment' }, { value: 'order.created', group: 'order' }], 'finance');
    expect(groups.map((g) => g.group)).toEqual(['Invoice', 'Payment']);
  });

  it('parses recipients and conditions', () => {
    expect(splitRecipients('a@x.com, FINANCE_MANAGER\n\na@x.com')).toEqual(['a@x.com', 'FINANCE_MANAGER']);
    expect(conditionsFrom({ field: ' amount ', operator: 'gte', value: '5000' })).toEqual({ field: 'amount', operator: 'gte', value: '5000' });
    expect(conditionsFrom({ field: '', operator: 'eq', value: 'x' })).toBeNull();
    expect(conditionInput({ status: 'x' })).toEqual({ field: '', operator: 'eq', value: '' });
  });

  it('summarises a test send', () => {
    expect(testSummary({ channel: 'email', delivered: ['a@x.com'], failed: [{ to: 'bob', reason: 'No such user or role in this company' }] }))
      .toBe('Sent by email to a@x.com. Not reached: bob: No such user or role in this company');
  });
});
