import {
  canonicalTicketStatus,
  isOpenTicketStatus,
  OPEN_TICKET_STATUS_VALUES,
  UNWORKED_TICKET_STATUS_VALUES,
} from '../../../src/modules/support/services/ticket-status';

describe('support ticket status', () => {
  it('reads the Prisma default `open` as an unworked ticket', () => {
    expect(canonicalTicketStatus('open')).toBe('new');
    expect(canonicalTicketStatus('Open')).toBe('new');
    expect(isOpenTicketStatus('open')).toBe(true);
  });

  it('maps legacy spellings onto the desk workflow', () => {
    expect(canonicalTicketStatus('In Progress')).toBe('in_progress');
    expect(canonicalTicketStatus('on-hold')).toBe('pending');
    expect(canonicalTicketStatus('reopened')).toBe('in_progress');
  });

  it('does not count finished tickets as open', () => {
    for (const s of ['resolved', 'closed', 'cancelled', 'Closed', '', null]) {
      expect(isOpenTicketStatus(s)).toBe(false);
    }
  });

  it('database filters include `open`', () => {
    expect(OPEN_TICKET_STATUS_VALUES).toContain('open');
    expect(UNWORKED_TICKET_STATUS_VALUES).toEqual(expect.arrayContaining(['new', 'open']));
  });
});
