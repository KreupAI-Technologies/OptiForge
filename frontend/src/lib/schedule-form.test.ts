import { asDateTime, daysOf, fromItem, scheduleBody, toItem, workingHours, type ScheduleForm } from './schedule-form';

describe('schedule form', () => {
  it('reads both ways a time is stored', () => {
    expect(asDateTime('2026-08-31 06:00')).toBe('2026-08-31T06:00');
    expect(asDateTime('2026-08-31T06:00:00.000Z')).toBe('2026-08-31T06:00');
    expect(asDateTime('2026-08-31')).toBe('2026-08-31T08:00');
    expect(asDateTime(null)).toBe('');
  });

  it('counts working hours', () => {
    expect(daysOf('2026-08-31', '2026-09-02')).toBe(3);
    expect(workingHours('2026-08-31T08:00', '2026-08-31T12:30')).toBe(4.5);
    expect(workingHours('2026-08-31T06:00', '2026-09-01T14:00')).toBe(16);
    expect(workingHours('2026-08-31T22:00', '2026-09-01T06:00')).toBe(8);
    expect(workingHours('', '2026-09-01T06:00')).toBe(0);
  });

  it('takes from the work order what the entry leaves out, and keeps what the form does not show', () => {
    const order = { id: 'u1', workOrderNumber: 'WO-1', itemName: 'Hood', itemCode: 'H1', plannedQuantity: '4', priority: 'High', materialsIssued: true };
    const row = fromItem({ workOrder: 'WO-1', workCenter: 'WC-CUT', startTime: '2026-09-01T06:00', endTime: '2026-09-01T14:00', operation: 'OP-1' }, new Map([['WO-1', order]]));
    expect(row).toMatchObject({ id: 'WO-1', product: 'Hood', quantity: 4, workCenter: 'WC-CUT', priority: 1, estimatedHours: 8, materialsIssued: true });
    expect(toItem(row, 0)).toMatchObject({ workOrder: 'WO-1', workOrderNumber: 'WO-1', operation: 'OP-1', sequence: 1, duration: 8 });
  });

  it('saves a line with one order under the times of that order', () => {
    const row = fromItem({ workOrder: 'WO-1', workCenter: 'WC-CUT', startTime: '2026-09-01T06:00', endTime: '2026-09-02T14:00' }, new Map());
    const form: ScheduleForm = { kind: 'line', id: 'x', scheduleId: 'S', period: 'P', startDate: '2026-09-01', endDate: '2026-09-02', status: 'scheduled', schedulingMethod: '', workOrders: [row], constraints: [] };
    expect(scheduleBody(form)).toMatchObject({ plannedStart: '2026-09-01 06:00', plannedEnd: '2026-09-02 14:00', workCenter: 'WC-CUT' });
    expect(scheduleBody({ ...form, kind: 'schedule' })).toMatchObject({ totalWorkOrders: 1, totalScheduledHours: 16 });
  });
});
