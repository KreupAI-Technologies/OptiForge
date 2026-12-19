import { formatCount, timeAgo } from './dashboard-overview.service';

describe('dashboard overview helpers', () => {
  it('shows unknown counts as a dash, never as zero', () => {
    expect(formatCount(null)).toBe('—');
    expect(formatCount(undefined)).toBe('—');
    expect(formatCount(0)).toBe('0');
    expect(formatCount(123456)).toBe('1,23,456');
  });

  it('formats relative times', () => {
    const now = new Date('2026-12-19T12:00:00Z');
    expect(timeAgo('2026-12-19T11:59:40Z', now)).toBe('just now');
    expect(timeAgo('2026-12-19T11:45:00Z', now)).toBe('15m ago');
    expect(timeAgo('2026-12-19T09:00:00Z', now)).toBe('3h ago');
    expect(timeAgo('2026-12-17T12:00:00Z', now)).toBe('2d ago');
  });
});
