import {
  evaluateCondition,
  factKey,
} from '../../../src/modules/support/services/support-automation-engine.service';

describe('support automation conditions', () => {
  const facts = {
    priority: 'high',
    category: 'Network',
    subject: 'VPN keeps dropping',
    tags: ['vpn', 'remote'],
    ticketType: 'incident',
  };

  it('maps the field names the UI uses', () => {
    expect(factKey('Ticket Type')).toBe('ticketType');
    expect(factKey('Category')).toBe('category');
    expect(factKey('nonsense')).toBeUndefined();
  });

  it.each([
    [{ field: 'Priority', operator: 'equals', value: 'HIGH' }, true],
    [{ field: 'Priority', operator: 'in', value: 'urgent, high' }, true],
    [{ field: 'Priority', operator: 'not equals', value: 'high' }, false],
    [{ field: 'Subject', operator: 'contains', value: 'vpn' }, true],
    [{ field: 'Tags', operator: 'equals', value: 'remote' }, true],
    [{ field: 'Category', operator: 'starts with', value: 'net' }, true],
    [{ field: 'Unknown', operator: 'equals', value: 'x' }, false],
  ])('%j -> %s', (c, expected) => {
    expect(evaluateCondition(c, facts).passed).toBe(expected);
  });
});
