import {
  matchesConditions, normaliseChannel, parseRecipients, payloadLines, ruleMessage,
} from '../../../src/modules/it-admin/services/notification-rule-dispatch';

describe('notification rule dispatch rules', () => {
  it('normalises channel spellings', () => {
    expect(normaliseChannel('in_app')).toBe('in-app');
    expect(normaliseChannel('SMS')).toBe('sms');
    expect(normaliseChannel(undefined)).toBe('email');
  });

  it('matches single, list and equality-map conditions', () => {
    const p = { status: 'Approved', totalAmount: 150000, order: { region: 'South' } };
    expect(matchesConditions(null, p)).toBe(true);
    expect(matchesConditions({ field: 'totalAmount', operator: 'gte', value: 100000 }, p)).toBe(true);
    expect(matchesConditions({ field: 'totalAmount', operator: '>', value: 200000 }, p)).toBe(false);
    expect(matchesConditions({ all: [{ field: 'order.region', value: 'South' }, { field: 'status', operator: 'contains', value: 'appr' }] }, p)).toBe(true);
    expect(matchesConditions({ status: 'Rejected' }, p)).toBe(false);
  });

  it('builds a message from scalar payload fields', () => {
    expect(payloadLines({ eventId: 'x', orderNumber: 'SO-1', totalAmount: 5, items: [1] })).toEqual(['Order Number: SO-1', 'Total Amount: 5']);
    expect(ruleMessage({ name: 'Big order', description: 'Check credit' }, 'order.created', { orderNumber: 'SO-1' }, true)).toEqual({
      title: '[Test] Big order', text: 'Check credit\nEvent: order.created\nOrder Number: SO-1',
    });
  });

  it('splits recipients into emails, phones and user references', () => {
    expect(parseRecipients(['a@x.com', 'A@x.com', '+91 98765 43210', 'jdoe', ' ', 'finance-head'])).toEqual({
      emails: ['a@x.com'], phones: ['+919876543210'], users: ['jdoe', 'finance-head'],
    });
  });
});
