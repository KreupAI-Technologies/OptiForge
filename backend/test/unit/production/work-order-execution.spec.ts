import { buildExecution } from '../../../src/modules/production/services/work-order-execution';

describe('buildExecution', () => {
  const wo = {
    plannedQuantity: 10,
    producedQuantity: 6,
    createdAt: new Date('2026-12-01T08:00:00Z'),
    createdBy: 'planner',
    startedAt: new Date('2026-12-02T08:00:00Z'),
    startedBy: 'super',
  };
  const ops = [
    {
      sequenceNumber: 20,
      operationId: 'op-b',
      operationName: 'Weld',
      workCenterName: 'W1',
      runTimePerUnitMinutes: 30,
    },
    {
      sequenceNumber: 10,
      operationId: 'op-a',
      operationCode: 'CUT',
      operationName: 'Cut',
      workCenterName: 'C1',
      setupTimeMinutes: 30,
      runTimePerUnitMinutes: 6,
      numberOfOperators: 2,
    },
  ];
  const entries = [
    {
      id: 'e1',
      entryNumber: 'PE-1',
      operationId: 'op-a',
      postingDate: '2026-12-02',
      quantity: 10,
      totalTimeMinutes: 120,
      laborEntries: [
        { operatorName: 'Asha', hoursWorked: 2 },
        { operatorName: 'Ravi', hoursWorked: 2 },
      ],
      shift: 'A',
    },
    {
      id: 'e2',
      entryNumber: 'PE-2',
      operationCode: 'X',
      postingDate: '2026-12-03',
      quantity: 6,
      rejectedQuantity: 1,
      scrapQuantity: 1,
      rejectionReason: 'Porosity',
      totalTimeMinutes: 180,
      operatorName: 'Mo',
      downtimeMinutes: 20,
    },
    {
      id: 'e3',
      entryNumber: 'PE-3',
      operationId: 'op-b',
      status: 'Cancelled',
      quantity: 99,
      totalTimeMinutes: 999,
    },
  ];
  const downtime = [
    {
      id: 'd1',
      startTime: '2026-12-03T10:00:00Z',
      durationMinutes: 40,
      category: 'breakdown',
      reason: 'Motor',
      correctiveAction: 'Replaced',
    },
  ];
  const inspections = [
    {
      id: 'i1',
      inspectionNumber: 'QI-1',
      inspectionType: 'In-Process',
      result: 'Passed',
      actualEndTime: '2026-12-03T12:00:00Z',
      parametersChecked: 5,
      parametersPassed: 5,
    },
  ];
  const ncrs = [
    {
      id: 'n1',
      ncrNumber: 'NCR-1',
      title: 'Weld porosity',
      detectedDate: '2026-12-03T13:00:00Z',
      affectedQuantity: 1,
      disposition: 'Scrap',
      dispositionApprovedBy: 'qa',
    },
  ];
  const x = buildExecution(wo, ops, entries, downtime, inspections, ncrs);

  it('lays out operations in sequence against their entries', () => {
    expect(
      x.operations.map((o) => [
        o.sequence,
        o.operationName,
        o.plannedMinutes,
        o.actualMinutes,
        o.producedQuantity,
        o.completionPercentage,
        o.status,
      ]),
    ).toEqual([
      [10, 'Cut', 90, 120, 10, 100, 'completed'],
      [20, 'Weld', 300, 0, 0, 0, 'pending'],
    ]);
    expect(x.operations[0].operators).toEqual(['Asha', 'Ravi']);
    expect(x.unassignedEntries).toBe(1);
  });

  it('ignores cancelled entries and lists progress newest first', () => {
    expect(x.progress.map((p) => p.entryNumber)).toEqual(['PE-2', 'PE-1']);
    expect(x.progress[1].operator).toBe('Asha, Ravi');
  });

  it('computes labour and machine hours', () => {
    // planned: cut (30 + 6*10) * 2 ops = 180 min, weld 30*10 = 300 min => 8 h
    // earned for 6: cut (30 + 36) * 2 = 132, weld 180 => 312 min = 5.2 h; booked 4 h + 3 h = 7 h
    expect(x.labor).toEqual({
      plannedHours: 8,
      earnedHours: 5.2,
      actualHours: 7,
      efficiency: 74.3,
    });
    // operating 300 min = 5 h; downtime 40 + 20 = 1 h
    expect(x.machine).toEqual({ operatingHours: 5, downtimeHours: 1, utilization: 83.3 });
  });

  it('collects rejections, inspections and the activity timeline', () => {
    expect(
      x.rejections.map((r) => [r.source, r.reference, r.quantity, r.reason, r.disposition]),
    ).toEqual([
      ['NCR', 'NCR-1', 1, 'Weld porosity', 'Scrap'],
      ['Production entry', 'PE-2', 1, 'Porosity', 'Scrap'],
    ]);
    expect(x.inspections[0]).toMatchObject({
      number: 'QI-1',
      result: 'Passed',
      parametersPassed: 5,
    });
    expect(x.activity.map((a) => a.action)).toEqual([
      'NCR raised',
      'Inspection',
      'Downtime',
      'Production booked',
      'Started',
      'Production booked',
      'Created',
    ]);
  });
});
