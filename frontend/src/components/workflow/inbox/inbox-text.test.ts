import { dayGroup, dueText, initials, money, shortTime, snoozeUntil } from './inbox-text';

const now = new Date(2026, 11, 27, 12); // a Sunday
const at = (day: number, hour = 9) => new Date(2026, 11, day, hour).toISOString();

describe('inbox texts', () => {
  it('groups by the calendar day, not by 24 hours', () => {
    expect(dayGroup(at(27, 1), now)).toBe('Today');
    expect(dayGroup(at(26, 23), now)).toBe('Yesterday');
    expect(dayGroup(at(21), now)).toBe('Last 7 days');
    expect(dayGroup(at(1), now)).toBe('Last 30 days');
    expect(dayGroup(new Date(2026, 9, 1).toISOString(), now)).toBe('Older');
  });

  it('shows the time today and the day before that', () => {
    expect(shortTime(at(27, 9), now)).toBe('09:00');
    expect(shortTime(at(25), now)).toBe('Fri');
    expect(shortTime(at(5), now)).toBe('05 Dec');
  });

  it('says how late or how close a deadline is', () => {
    const due = (h: number, status: 'pending' | 'approved' = 'pending') =>
      dueText({ dueAt: new Date(now.getTime() + h * 3_600_000).toISOString(), status }, now.getTime());
    expect(due(5)).toBe('Due in 5 h');
    expect(due(-72)).toBe('3 days late');
    expect(due(-72, 'approved')).toBe('');
    expect(dueText({ dueAt: null, status: 'pending' })).toBe('');
  });

  it('snoozes to the next Monday morning, never today', () => {
    expect(snoozeUntil('week', now)).toEqual(new Date(2026, 11, 28, 9));
    expect(snoozeUntil('week', new Date(2026, 11, 28, 8))).toEqual(new Date(2027, 0, 4, 9));
    expect(snoozeUntil('tomorrow', now)).toEqual(new Date(2026, 11, 28, 9));
  });

  it('writes amounts and initials', () => {
    expect(money(-650, 'INR')).toBe('-₹650');
    expect(money(234230, 'INR')).toBe('₹2,34,230');
    expect(initials('Meera Nair')).toBe('MN');
    expect(initials('')).toBe('?');
  });
});
