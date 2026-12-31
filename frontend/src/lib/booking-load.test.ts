import { loads, runsOn, type Booking } from './booking-load';

const booking = (over: Partial<Booking>): Booking => ({
  id: 'b', personId: 'p1', personName: 'Asha', role: 'Lead', projectId: 'x', projectName: 'X', phase: '',
  hours: 80, percent: 60, startDate: '2026-12-01', endDate: '2026-12-31', hourlyRate: 100, ...over,
});

describe('resource load', () => {
  it('counts the first and last day, and open ends', () => {
    expect(runsOn(booking({}), '2026-12-31')).toBe(true);
    expect(runsOn(booking({}), '2027-01-01')).toBe(false);
    expect(runsOn(booking({ startDate: '', endDate: '' }), '2030-01-01')).toBe(true);
  });

  it('adds up what runs on the day and keeps the rest listed', () => {
    const [p] = loads([{ id: 'p1', name: 'Asha', role: 'Lead' }], [booking({}), booking({ id: 'c', percent: 70 }), booking({ id: 'd', endDate: '2026-12-05' })], '2026-12-20');
    expect(p).toMatchObject({ allocated: 130, available: 0 });
    expect(p.bookings).toHaveLength(3);
  });

  it('lists a booked person who is not in the directory, once', () => {
    const list = loads([{ id: 'p1', name: 'Asha', role: 'Lead' }], [booking({ personId: 'p9', personName: 'Ravi' }), booking({ id: 'c', personId: 'p9', personName: 'Ravi' })], '2026-12-20');
    expect(list.map((p) => p.name)).toEqual(['Asha', 'Ravi']);
    expect(list[0].available).toBe(100);
  });
});
