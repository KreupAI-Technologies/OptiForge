import { scheduleFigures, sequenceWorkOrders } from './schedule-sequence';

const order = (id: string, workCenter: string, startDate: string, endDate: string, estimatedHours = 4, priority = 1) => ({
  id, workCenter, startDate, endDate, estimatedHours, priority,
});

describe('sequenceWorkOrders', () => {
  const schedule = {
    startDate: '2026-12-01', endDate: '2026-12-10',
    workOrders: [order('a', 'Cut', '2026-12-02T08:00', '2026-12-05T08:00', 6, 2), order('b', 'Cut', '2026-12-03T08:00', '2026-12-04T08:00', 2, 1), order('c', 'Weld', '', '', 3)],
  };
  const dates = (algorithm: string, finite = true) => Object.fromEntries(sequenceWorkOrders(schedule, algorithm, finite).map((w) => [w.id, `${w.startDate} ${w.endDate}`]));

  it('puts the shortest first, one after the other on a work centre', () => {
    expect(dates('spt')).toEqual({ a: '2026-12-01T10:00 2026-12-01T16:00', b: '2026-12-01T08:00 2026-12-01T10:00', c: '2026-12-01T08:00 2026-12-01T11:00' });
  });
  it('starts everything together without a capacity limit', () => {
    expect(dates('forward', false).b).toBe('2026-12-01T08:00 2026-12-01T10:00');
  });
  it('plans backward from the end of the schedule', () => {
    expect(dates('backward')).toMatchObject({ b: '2026-12-10T16:00 2026-12-10T18:00', a: '2026-12-10T10:00 2026-12-10T16:00' });
  });
});

describe('scheduleFigures', () => {
  const planned = (id: string, workCenter: string, from: string, to: string) => ({ id, workCenter, plannedStartDate: `2026-12-01T${from}`, plannedEndDate: `2026-12-01T${to}` });

  it('gives each order the time it can slip and finds the ones that set the end', () => {
    const f = scheduleFigures([planned('a', 'Cut', '08:00', '10:00'), planned('b', 'Cut', '12:00', '18:00'), planned('c', 'Weld', '08:00', '11:00')]);
    expect(Object.fromEntries(f.slack)).toEqual({ a: 2, b: 0, c: 7 });
    expect(f.spanHours).toBe(10);
    expect(f.utilization).toBe(55);
  });
  it('counts a work centre once when two orders overlap', () => {
    const f = scheduleFigures([planned('a', 'Cut', '08:00', '12:00'), planned('b', 'Cut', '08:00', '12:00')]);
    expect(f.utilization).toBe(100);
  });
  it('says nothing without dates', () => {
    expect(scheduleFigures([{ id: 'a', workCenter: 'Cut', plannedStartDate: '', plannedEndDate: '' }])).toMatchObject({ spanHours: 0, utilization: null });
  });
});
