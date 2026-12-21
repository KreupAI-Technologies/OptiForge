/**
 * What happened on a work order: its routing operations against the
 * production entries booked to them, downtime, inspections, NCRs, labour and
 * machine hours, and an activity timeline. Pure: the service loads the rows.
 *
 * - Planned minutes of an operation = setup + teardown + run per unit x qty.
 * - Labour efficiency = standard hours earned for the quantity produced
 *   (per operation, x operators) / actual labour hours booked.
 * - Machine utilisation = operating hours / (operating + downtime hours).
 */

export interface ExecWorkOrder {
  plannedQuantity: number | string;
  producedQuantity?: number | string | null;
  submittedAt?: Date | null;
  submittedBy?: string | null;
  releasedAt?: Date | null;
  releasedBy?: string | null;
  startedAt?: Date | null;
  startedBy?: string | null;
  completedAt?: Date | null;
  completedBy?: string | null;
  closedAt?: Date | null;
  closedBy?: string | null;
  cancelledAt?: Date | null;
  cancelledBy?: string | null;
  cancellationReason?: string | null;
  createdAt?: Date | null;
  createdBy?: string | null;
}

export interface ExecRoutingOp {
  sequenceNumber: number;
  operationId?: string;
  operationCode?: string;
  operationName: string;
  workCenterName?: string;
  setupTimeMinutes?: number;
  runTimePerUnitMinutes?: number;
  teardownTimeMinutes?: number;
  numberOfOperators?: number;
}

export interface ExecEntry {
  id: string;
  entryNumber?: string;
  status?: string;
  postingDate?: Date | string | null;
  operationId?: string | null;
  operationCode?: string | null;
  quantity?: number | string | null;
  rejectedQuantity?: number | string | null;
  scrapQuantity?: number | string | null;
  totalTimeMinutes?: number | string | null;
  downtimeMinutes?: number | string | null;
  laborEntries?: Array<{ operatorName?: string; hoursWorked?: number | string }> | null;
  operatorName?: string | null;
  shift?: string | null;
  rejectionReason?: string | null;
  createdBy?: string | null;
}

export interface ExecDowntime {
  id: string;
  downtimeNumber?: string;
  startTime: Date | string;
  durationMinutes?: number | null;
  category?: string;
  reason?: string;
  description?: string | null;
  correctiveAction?: string | null;
  status?: string;
  shiftId?: string | null;
  reportedBy?: string;
}

export interface ExecInspection {
  id: string;
  inspectionNumber?: string;
  inspectionType?: string;
  status?: string;
  result?: string;
  actualEndTime?: Date | string | null;
  scheduledDate?: Date | string | null;
  inspectedByName?: string | null;
  parametersChecked?: number | null;
  parametersPassed?: number | null;
  parametersFailed?: number | null;
  acceptedQuantity?: number | string | null;
  rejectedQuantity?: number | string | null;
  remarks?: string | null;
}

export interface ExecNcr {
  id: string;
  ncrNumber?: string;
  title?: string;
  defectType?: string | null;
  detectedDate?: Date | string | null;
  affectedQuantity?: number | string | null;
  disposition?: string | null;
  dispositionApprovedBy?: string | null;
  status?: string;
  reportedByName?: string | null;
}

const n = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const r1 = (v: number) => Math.round(v * 10) / 10;
const iso = (v: unknown) => (v ? new Date(v as any).toISOString() : null);

export function buildExecution(
  wo: ExecWorkOrder,
  routingOps: ExecRoutingOp[],
  entries: ExecEntry[],
  downtime: ExecDowntime[],
  inspections: ExecInspection[],
  ncrs: ExecNcr[],
) {
  const qty = n(wo.plannedQuantity);
  const booked = entries.filter((e) => String(e.status ?? '').toLowerCase() !== 'cancelled');
  const ops = [...routingOps].sort((a, b) => a.sequenceNumber - b.sequenceNumber);

  const forOp = (op: ExecRoutingOp) =>
    booked.filter(
      (e) =>
        (op.operationId && e.operationId === op.operationId) ||
        (op.operationCode && e.operationCode === op.operationCode),
    );
  // Entries not tied to a routing operation count for the work order as a whole.
  const untied = booked.filter((e) => !ops.some((op) => forOp(op).includes(e)));

  const operations = ops.map((op) => {
    const mine = forOp(op);
    const produced = mine.reduce((s, e) => s + n(e.quantity), 0);
    const setup = n(op.setupTimeMinutes) + n(op.teardownTimeMinutes);
    const plannedMinutes = setup + n(op.runTimePerUnitMinutes) * qty;
    const actualMinutes = mine.reduce((s, e) => s + n(e.totalTimeMinutes), 0);
    const completion = qty ? Math.min(100, Math.round((produced / qty) * 100)) : 0;
    const dates = mine
      .map((e) => e.postingDate)
      .filter(Boolean)
      .map((d) => new Date(d as any).getTime())
      .sort((a, b) => a - b);
    return {
      id: op.operationId || op.operationCode || String(op.sequenceNumber),
      sequence: op.sequenceNumber,
      operationName: op.operationName,
      workCenter: op.workCenterName ?? '',
      setupMinutes: setup,
      runMinutesPerUnit: n(op.runTimePerUnitMinutes),
      plannedMinutes: r1(plannedMinutes),
      actualMinutes: r1(actualMinutes),
      producedQuantity: produced,
      completionPercentage: completion,
      status: completion >= 100 ? 'completed' : mine.length ? 'in_progress' : 'pending',
      firstEntry: dates.length ? new Date(dates[0]).toISOString() : null,
      lastEntry: dates.length ? new Date(dates[dates.length - 1]).toISOString() : null,
      operators: [
        ...new Set(
          mine
            .flatMap((e) => [e.operatorName, ...(e.laborEntries ?? []).map((l) => l.operatorName)])
            .filter(Boolean) as string[],
        ),
      ],
    };
  });

  const progress = [...booked]
    .sort(
      (a, b) => new Date(b.postingDate as any).getTime() - new Date(a.postingDate as any).getTime(),
    )
    .map((e) => ({
      id: e.id,
      entryNumber: e.entryNumber ?? '',
      date: iso(e.postingDate),
      shift: e.shift ?? '',
      operation: e.operationCode ?? '',
      quantityProduced: n(e.quantity),
      quantityRejected: n(e.rejectedQuantity),
      quantityScrap: n(e.scrapQuantity),
      operator:
        e.operatorName ||
        (e.laborEntries ?? [])
          .map((l) => l.operatorName)
          .filter(Boolean)
          .join(', '),
      status: e.status ?? '',
    }));

  // Labour: standard hours earned for what was produced vs hours booked.
  const producedTotal = n(wo.producedQuantity) || booked.reduce((s, e) => s + n(e.quantity), 0);
  const stdHours = (q: number) =>
    ops.reduce(
      (s, op) =>
        s +
        ((n(op.setupTimeMinutes) + n(op.teardownTimeMinutes) + n(op.runTimePerUnitMinutes) * q) *
          Math.max(1, n(op.numberOfOperators))) /
          60,
      0,
    );
  const laborBooked = booked.reduce((s, e) => {
    const lab = (e.laborEntries ?? []).reduce((t, l) => t + n(l.hoursWorked), 0);
    return s + (lab || n(e.totalTimeMinutes) / 60);
  }, 0);
  const earned = producedTotal ? stdHours(producedTotal) : 0;

  const operatingHours = booked.reduce((s, e) => s + n(e.totalTimeMinutes), 0) / 60;
  const downtimeHours =
    (downtime.reduce((s, d) => s + n(d.durationMinutes), 0) +
      booked.reduce((s, e) => s + n(e.downtimeMinutes), 0)) /
    60;

  const activity: Array<{ at: string; action: string; by: string; details: string }> = [];
  const stamp = (at: unknown, action: string, by?: string | null, details = '') => {
    if (at) activity.push({ at: iso(at)!, action, by: by ?? '', details });
  };
  stamp(wo.createdAt, 'Created', wo.createdBy);
  stamp(wo.submittedAt, 'Submitted', wo.submittedBy);
  stamp(wo.releasedAt, 'Released', wo.releasedBy);
  stamp(wo.startedAt, 'Started', wo.startedBy);
  stamp(wo.completedAt, 'Completed', wo.completedBy);
  stamp(wo.closedAt, 'Closed', wo.closedBy);
  stamp(wo.cancelledAt, 'Cancelled', wo.cancelledBy, wo.cancellationReason ?? '');
  for (const e of booked) {
    stamp(
      e.postingDate,
      'Production booked',
      e.operatorName || e.createdBy,
      `${e.entryNumber ?? ''}: ${n(e.quantity)} produced${n(e.rejectedQuantity) ? `, ${n(e.rejectedQuantity)} rejected` : ''}`,
    );
  }
  for (const d of downtime)
    stamp(
      d.startTime,
      'Downtime',
      d.reportedBy,
      `${d.category ?? ''}: ${d.reason ?? ''}${d.durationMinutes ? ` (${d.durationMinutes} min)` : ''}`,
    );
  for (const i of inspections)
    stamp(
      i.actualEndTime ?? i.scheduledDate,
      'Inspection',
      i.inspectedByName,
      `${i.inspectionNumber ?? ''} ${i.inspectionType ?? ''}: ${i.result ?? i.status ?? ''}`,
    );
  for (const c of ncrs)
    stamp(c.detectedDate, 'NCR raised', c.reportedByName, `${c.ncrNumber ?? ''}: ${c.title ?? ''}`);
  activity.sort((a, b) => b.at.localeCompare(a.at));

  return {
    operations,
    unassignedEntries: untied.length,
    progress,
    downtime: downtime
      .map((d) => ({
        id: d.id,
        number: d.downtimeNumber ?? '',
        date: iso(d.startTime),
        shift: d.shiftId ?? '',
        category: d.category ?? 'other',
        reason: d.reason ?? '',
        durationMinutes: n(d.durationMinutes),
        description: d.description ?? '',
        actionTaken: d.correctiveAction ?? '',
        status: d.status ?? '',
      }))
      .sort((a, b) => String(b.date).localeCompare(String(a.date))),
    inspections: inspections.map((i) => ({
      id: i.id,
      number: i.inspectionNumber ?? '',
      type: i.inspectionType ?? '',
      date: iso(i.actualEndTime ?? i.scheduledDate),
      inspector: i.inspectedByName ?? '',
      parametersChecked: n(i.parametersChecked),
      parametersPassed: n(i.parametersPassed),
      parametersFailed: n(i.parametersFailed),
      accepted: n(i.acceptedQuantity),
      rejected: n(i.rejectedQuantity),
      result: i.result ?? i.status ?? '',
      remarks: i.remarks ?? '',
    })),
    rejections: [
      ...ncrs.map((c) => ({
        id: c.id,
        source: 'NCR',
        reference: c.ncrNumber ?? '',
        date: iso(c.detectedDate),
        quantity: n(c.affectedQuantity),
        reason: c.defectType || c.title || '',
        disposition: c.disposition ?? 'Pending',
        approvedBy: c.dispositionApprovedBy ?? '',
      })),
      ...booked
        .filter((e) => n(e.rejectedQuantity) > 0)
        .map((e) => ({
          id: e.id,
          source: 'Production entry',
          reference: e.entryNumber ?? '',
          date: iso(e.postingDate),
          quantity: n(e.rejectedQuantity),
          reason: e.rejectionReason ?? '',
          disposition: n(e.scrapQuantity) ? 'Scrap' : '',
          approvedBy: '',
        })),
    ],
    labor: {
      plannedHours: r1(stdHours(qty)),
      earnedHours: r1(earned),
      actualHours: r1(laborBooked),
      efficiency: laborBooked ? r1((earned / laborBooked) * 100) : null,
    },
    machine: {
      operatingHours: r1(operatingHours),
      downtimeHours: r1(downtimeHours),
      utilization:
        operatingHours + downtimeHours
          ? r1((operatingHours / (operatingHours + downtimeHours)) * 100)
          : null,
    },
    activity,
  };
}
