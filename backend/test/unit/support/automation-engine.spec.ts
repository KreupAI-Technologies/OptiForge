import {
  coversAny,
  evaluateCondition,
  factKey,
  fillPlaceholders,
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

describe('coversAny', () => {
  it.each([
    ['Blast Chillers', 'Blast Chillers & Refrigeration', true],
    ['Combi Oven Diagnostics', 'Combi Ovens', true],
    ['Induction Ranges', 'Combi Ovens', false],
    ['IoT Telemetry', 'telemetry', true],
    ['', 'Combi Ovens', false],
  ])('skill %s for %s -> %s', (skill, wanted, expected) => {
    expect(coversAny(skill, [wanted])).toBe(expected);
  });
});

describe('fillPlaceholders', () => {
  it('fills what the ticket holds, however the name is written', () => {
    expect(
      fillPlaceholders('{{ticketNumber}} / {{ ticket_number }} for {{customer_name}}', {
        ticketNumber: 'T-1',
        customerName: 'Asha',
      }),
    ).toBe('T-1 / T-1 for Asha');
  });

  it('leaves a readable blank for what it cannot fill', () => {
    expect(fillPlaceholders('{{engineerName}} arrives {{eta}}', { eta: null })).toBe(
      '[engineer name] arrives [eta]',
    );
  });
});
