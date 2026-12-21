/**
 * One reading of support ticket statuses for the desk, SLA checks,
 * automation and analytics. The desk writes new/assigned/in_progress/
 * pending, but the Prisma column defaults to `open`, and older or imported
 * rows use title case ("In Progress"), on_hold or reopened.
 */

/** `In Progress`, `in-progress` and `IN_PROGRESS` all read as `in_progress`. */
export const normalizeTicketStatus = (status: string | null | undefined): string =>
  (status ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');

/** Statuses the desk's workflow knows, with legacy aliases mapped onto them (`open` is an unworked ticket, like `new`). */
const ALIASES: Record<string, string> = {
  open: 'new',
  reopened: 'in_progress',
  on_hold: 'pending',
};

export const canonicalTicketStatus = (status: string | null | undefined): string => {
  const s = normalizeTicketStatus(status);
  return ALIASES[s] ?? s;
};

const OPEN_STATUSES = new Set(['new', 'assigned', 'in_progress', 'pending']);

export const isOpenTicketStatus = (status: string | null | undefined): boolean =>
  OPEN_STATUSES.has(canonicalTicketStatus(status));

/**
 * Stored values that count as open, for database filters (which can't
 * normalise case). Covers what the desk writes and the legacy spellings.
 */
export const OPEN_TICKET_STATUS_VALUES = [
  'new',
  'open',
  'assigned',
  'in_progress',
  'pending',
  'on_hold',
  'reopened',
  'New',
  'Open',
  'Assigned',
  'In Progress',
  'Pending',
  'On Hold',
  'Reopened',
];

/** Stored values for a ticket nobody has worked on yet. */
export const UNWORKED_TICKET_STATUS_VALUES = ['new', 'open', 'New', 'Open'];
