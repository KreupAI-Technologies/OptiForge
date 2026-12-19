import { dashboardFigures } from './dashboard-figures';

describe('dashboardFigures', () => {
  const now = new Date('2026-12-19T12:00:00Z');
  it('measures from the records and says null when there is nothing to measure', () => {
    const empty = dashboardFigures([], [], [], [], [], now);
    expect(empty).toMatchObject({ avgOee: null, qualityRate: null, defectRate: null, onTimeRate: null, produced: 0, alerts: [] });
  });

  it('computes OEE, quality, on-time, late orders and alerts', () => {
    const f = dashboardFigures(
      [
        { workOrderNumber: 'WO-1', status: 'In Progress', producedQuantity: 90, rejectedQuantity: 10, plannedQuantity: 100, plannedEndDate: '2026-12-01' },
        { workOrderNumber: 'WO-2', status: 'Completed', producedQuantity: 10, rejectedQuantity: 0, actualEndDate: '2026-11-01', plannedEndDate: '2026-11-05' },
      ],
      [{ oee: 80 }, { oee: 70 }],
      [{ title: 'Spindle', status: 'open', priority: 'urgent' }],
      [{ ncrNumber: 'PNCR-1', title: 'Burr', severity: 'critical', status: 'open' }],
      [{ workstationCode: 'WS-1', status: 'Occupied' }, { workstationCode: 'WS-2', status: 'Available' }],
      now,
    );
    expect(f.avgOee).toBe(75);
    expect(f.qualityRate).toBe(90);
    expect(f.defectRate).toBe(10);
    expect(f.onTimeRate).toBe(100);
    expect(f.lateOrders).toBe(1);
    expect(f.produced).toBe(90);
    expect(f.machines).toEqual([{ name: 'WS-1', status: 'running' }, { name: 'WS-2', status: 'idle' }]);
    expect(f.alerts.map((a) => a.level)).toEqual(['critical', 'warning', 'info']);
  });
});
