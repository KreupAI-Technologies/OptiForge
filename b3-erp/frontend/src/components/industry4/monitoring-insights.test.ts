import { assessmentsFor, lineFlow, oeeView, productionAlerts, sensorSeries } from './monitoring-insights';

describe('monitoring insights', () => {
  it('oee: latest day weighted by planned time, trend against the previous day, line filter', () => {
    const records = [
      { recordDate: '2026-12-18', productionLineId: 'L1', plannedProductionTime: 480, operatingTime: 420, availability: 90, performance: 80, quality: 100, goodCount: 90, totalCount: 100, actualCycleTime: 30 },
      { recordDate: '2026-12-18', productionLineId: 'L1', plannedProductionTime: 240, operatingTime: 120, availability: 60, performance: 80, quality: 100, goodCount: 40, totalCount: 50, actualCycleTime: null },
      { recordDate: '2026-12-17', productionLineId: 'L1', plannedProductionTime: 480, operatingTime: 480, availability: 100, performance: 90, quality: 100 },
      { recordDate: '2026-12-19', productionLineId: 'L2', plannedProductionTime: 480, operatingTime: 480, availability: 100, performance: 100, quality: 100 },
    ];
    const v = oeeView(records, 'L1')!;
    expect(v.day).toBe('2026-12-18');
    expect(v.records).toBe(2);
    expect(v.availability).toBeCloseTo(80); // (90*480 + 60*240) / 720
    expect(v.oee).toBeCloseTo(64);
    expect(v.previousOee).toBeCloseTo(90);
    expect(v.trend).toBe('down');
    expect(v.plannedMinutes).toBe(720);
    expect(v.operatingMinutes).toBe(540);
    expect(v.goodCount).toBe(130);
    expect(v.totalCount).toBe(150);
    expect(v.avgCycleTime).toBe(30);
    expect(oeeView(records, 'all')!.day).toBe('2026-12-19');
    expect(oeeView(records, 'L3')).toBeNull();
    expect(oeeView([])).toBeNull();
  });

  it('sensors: one point per assessment, oldest first, thresholds give status', () => {
    const health = [
      { workCenterId: 'wc1', assessmentDate: '2026-12-18', sensorReadings: [{ sensorId: 't', sensorName: 'Motor temp', value: 60, unit: '°C', threshold: { min: 20, max: 80 } }] },
      { workCenterId: 'wc1', assessmentDate: '2026-12-17', sensorReadings: [{ sensorId: 't', sensorName: 'Motor temp', value: 50, unit: '°C', threshold: { min: 20, max: 80 } }] },
      { workCenterId: 'wc1', assessmentDate: '2026-12-19', sensorReadings: [{ sensorId: 't', sensorName: 'Motor temp', value: 85, unit: '°C', threshold: { min: 20, max: 80 } }, { sensorId: 'x', sensorName: 'Counter', value: 3, unit: '' }] },
      { workCenterId: 'wc2', assessmentDate: '2026-12-19', sensorReadings: [{ sensorId: 't', value: 1 }] },
    ];
    const series = sensorSeries(assessmentsFor(health, { id: 'wc1' }));
    const temp = series.find((s) => s.id === 't')!;
    expect(temp.type).toBe('temperature');
    expect(temp.readings.map((r) => r.value)).toEqual([50, 60, 85]);
    expect(temp.currentValue).toBe(85);
    expect(temp.trend).toBe('up');
    expect(temp.status).toBe('critical');
    const counter = series.find((s) => s.id === 'x')!;
    expect(counter.type).toBe('other');
    expect(counter.hasThreshold).toBe(false);
    expect(counter.status).toBe('normal');
    expect(assessmentsFor(health, null)).toEqual([]);
  });

  it('line flow: stations in sequence, open work orders placed with progress, downtime marks error', () => {
    const line = {
      id: 'L1',
      name: 'Line 1',
      workCenters: [
        { workCenterId: 'b', workCenterName: 'Weld', sequence: 2 },
        { workCenterId: 'a', workCenterName: 'Cut', sequence: 1 },
        { workCenterId: 'c', workCenterName: 'Pack', sequence: 3 },
      ],
    };
    const wcs = [{ id: 'a', efficiency: 90 }, { id: 'b', efficiency: 70 }, { id: 'c', status: 'Maintenance' }];
    const wos = [
      { id: 'w1', workOrderNumber: 'WO-1', workCenterId: 'a', status: 'In Progress', plannedQuantity: 10, producedQuantity: 5, rejectedQuantity: 1 },
      { id: 'w2', workOrderNumber: 'WO-2', workCenterId: 'b', status: 'Released', plannedQuantity: 4, producedQuantity: 0 },
      { id: 'w3', workOrderNumber: 'WO-3', workCenterId: 'b', status: 'Completed', plannedQuantity: 4, producedQuantity: 4 },
    ];
    const v = lineFlow(line, wcs, wos, [{ status: 'ongoing', workCenterId: 'b' }]);
    expect(v.stations.map((s) => s.name)).toEqual(['Cut', 'Weld', 'Pack']);
    expect(v.stations.map((s) => s.status)).toEqual(['active', 'error', 'maintenance']);
    expect(v.stations[0]).toMatchObject({ type: 'input', currentItem: 'WO-1', itemsProcessed: 5, efficiency: 90 });
    expect(v.items).toEqual([
      expect.objectContaining({ name: 'WO-1', currentStation: 0, progress: 50, status: 'processing' }),
      expect.objectContaining({ name: 'WO-2', currentStation: 1, progress: 0, status: 'pending' }),
    ]);
    expect([v.produced, v.rejected, v.planned]).toEqual([5, 1, 14]);
    expect(lineFlow(null, wcs, wos).stations).toEqual([]);
  });

  it('alerts: ongoing downtime, latest poor health, open anomalies, late work orders', () => {
    const now = new Date('2026-12-19T12:00:00Z');
    const alerts = productionAlerts(
      {
        downtime: [
          { id: 'd1', status: 'ongoing', downtimeType: 'unplanned', category: 'breakdown', reason: 'Spindle', startTime: '2026-12-19T11:00:00Z', machineName: 'CNC 1' },
          { id: 'd2', status: 'resolved', category: 'breakdown', startTime: '2026-12-19T10:00:00Z' },
        ],
        health: [
          { id: 'h1', equipmentId: 'e1', healthStatus: 'critical', healthScore: 30, assessmentDate: '2026-12-10', equipmentName: 'Press' },
          { id: 'h2', equipmentId: 'e1', healthStatus: 'good', healthScore: 85, assessmentDate: '2026-12-18', equipmentName: 'Press' },
          { id: 'h3', equipmentId: 'e2', healthStatus: 'poor', healthScore: 45, assessmentDate: '2026-12-18', equipmentName: 'Lathe' },
        ],
        anomalies: [
          { id: 'a1', status: 'detected', severity: 'medium', title: 'Scrap spike', metricName: 'scrap', metricValue: 9, expectedValue: 2, detectedAt: '2026-12-19T09:00:00Z' },
          { id: 'a2', status: 'resolved', severity: 'high', title: 'Old', detectedAt: '2026-12-19T09:00:00Z' },
        ],
        workOrders: [
          { id: 'w1', workOrderNumber: 'WO-1', status: 'In Progress', plannedEndDate: '2026-12-10T00:00:00Z', plannedQuantity: 10, producedQuantity: 2 },
          { id: 'w2', workOrderNumber: 'WO-2', status: 'In Progress', plannedEndDate: '2026-12-25T00:00:00Z' },
          { id: 'w3', workOrderNumber: 'WO-3', status: 'Completed', plannedEndDate: '2026-12-01T00:00:00Z' },
        ],
      },
      now,
    );
    expect(alerts.map((a) => a.id)).toEqual(['downtime-d1', 'anomaly-a1', 'health-h3', 'late-w1']);
    expect(alerts[0]).toMatchObject({ severity: 'critical', type: 'machine', source: 'CNC 1' });
    expect(alerts[0].message).toContain('60 min');
    expect(alerts[2]).toMatchObject({ severity: 'high', type: 'maintenance' });
    expect(alerts[3]).toMatchObject({ severity: 'high', actionUrl: '/production/work-orders/view/w1' });
  });
});
