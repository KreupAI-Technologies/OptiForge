import { ProductionOrphanService } from '@/services/production/production-orphan.service';
import { ProductionPlanningWiring } from '@/services/production/production-planning-wiring.service';

/**
 * The schedule edit page works on two kinds of record: a production schedule
 * with its list of work orders, and a single schedule line (one work order on
 * one work centre). Both open as the same form and are saved back as what
 * they were.
 */
export interface FormWorkOrder {
  /** Work order number, which is what the form shows. */
  id: string;
  product: string;
  productCode: string;
  quantity: number;
  startDate: string;
  endDate: string;
  workCenter: string;
  shift: string;
  priority: number;
  status: string;
  dependencies: string[];
  estimatedHours: number;
  operators: number;
  setupTime: number;
  /** From the work order: its materials have left the store. */
  materialsIssued?: boolean;
  /** The entry as the schedule stores it, so a save keeps what the form does not show. */
  stored?: Record<string, unknown>;
}

export interface FormWorkCenter {
  id: string;
  name: string;
  hoursPerDay: number;
}

export interface ScheduleForm {
  kind: 'schedule' | 'line';
  id: string;
  scheduleId: string;
  period: string;
  startDate: string;
  endDate: string;
  status: string;
  schedulingMethod: string;
  workOrders: FormWorkOrder[];
  constraints: { id: string; type: string; enabled: boolean; description: string }[];
}

type Raw = Record<string, any>;

/** "2026-08-31 06:00" or an ISO time, as a date-time box shows it. */
export const asDateTime = (v: unknown, time = '08:00') => {
  const text = String(v ?? '').replace(' ', 'T');
  if (!/^\d{4}-\d{2}-\d{2}/.test(text)) return '';
  return text.length >= 16 ? text.slice(0, 16) : `${text.slice(0, 10)}T${time}`;
};
const day = (v: unknown) => String(v ?? '').slice(0, 10);

/** Whole days from the first to the last day, both counted. */
export const daysOf = (from: string, to: string) => {
  const span = Date.parse(day(to)) - Date.parse(day(from));
  return Number.isFinite(span) && span >= 0 ? Math.round(span / 86_400_000) + 1 : 0;
};

/** Working hours between two times: the elapsed time, at most 8 hours a day once it runs over several days. */
export function workingHours(from: string, to: string): number {
  const days = daysOf(from, to);
  if (!days) return 0;
  const elapsed = (Date.parse(asDateTime(to)) - Date.parse(asDateTime(from))) / 3_600_000;
  const hours = days > 1 ? Math.min(elapsed, days * 8) : elapsed;
  return hours > 0 ? Math.round(hours * 10) / 10 : 0;
}

const RANK: Record<string, number> = { urgent: 1, high: 1, medium: 2, normal: 2, low: 3 };
const rank = (v: unknown) => (Number(v) > 0 ? Number(v) : RANK[String(v ?? '').toLowerCase()] ?? 2);

function fromOrder(o: Raw): FormWorkOrder {
  const startDate = asDateTime(o.plannedStartDate);
  const endDate = asDateTime(o.plannedEndDate, '16:00');
  return {
    id: String(o.workOrderNumber ?? o.id),
    product: o.itemName ?? '',
    productCode: o.itemCode ?? '',
    quantity: Number(o.plannedQuantity) || 0,
    startDate,
    endDate,
    workCenter: o.workCenterCode ?? '',
    shift: '',
    priority: rank(o.priority),
    status: String(o.status ?? '').toLowerCase(),
    dependencies: [],
    estimatedHours: workingHours(startDate, endDate),
    operators: 0,
    setupTime: 0,
    materialsIssued: Boolean(o.materialsIssued),
  };
}

const defined = (o: Partial<FormWorkOrder>) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && v !== null)) as Partial<FormWorkOrder>;

/** A work order of a stored schedule; what the entry leaves out comes from the work order itself. */
export function fromItem(it: Raw, orders: Map<string, Raw>): FormWorkOrder {
  const number = String(it.workOrderNumber ?? it.workOrder ?? it.workOrderId ?? it.itemId ?? '');
  const order = orders.get(number) ?? orders.get(String(it.workOrderId ?? ''));
  const startDate = asDateTime(it.startTime);
  const endDate = asDateTime(it.endTime);
  return {
    ...fromOrder(order ?? { workOrderNumber: number }),
    ...defined({
      product: it.itemName,
      productCode: it.itemCode,
      quantity: it.quantity === undefined ? undefined : Number(it.quantity) || 0,
      startDate,
      endDate,
      workCenter: it.workCenter ?? it.resourceId,
      shift: it.shift,
      priority: it.priority === undefined ? undefined : rank(it.priority),
      status: it.status,
      estimatedHours: Number(it.duration) || (startDate && endDate ? workingHours(startDate, endDate) : undefined),
      operators: it.operators,
      setupTime: it.setupTime,
    }),
    stored: it,
  };
}

/** The entry a schedule stores for a work order of the form. */
export const toItem = (w: FormWorkOrder, index: number): Raw => ({
  ...w.stored,
  workOrderNumber: w.id,
  itemCode: w.productCode,
  itemName: w.product,
  quantity: w.quantity,
  startTime: w.startDate,
  endTime: w.endDate,
  duration: w.estimatedHours,
  workCenter: w.workCenter,
  ...(w.stored?.resourceId ? { resourceId: w.workCenter } : {}),
  shift: w.shift,
  priority: w.priority,
  operators: w.operators,
  status: w.status,
  sequence: index + 1,
});

export interface LoadedSchedule {
  form: ScheduleForm;
  centers: FormWorkCenter[];
  /** Released or running work orders that are not on this schedule. */
  available: FormWorkOrder[];
}

/** Opens a schedule or a schedule line; null when neither has the id. */
export async function loadScheduleForm(id: string): Promise<LoadedSchedule | null> {
  const [orders, centerRows, schedule] = await Promise.all([
    ProductionOrphanService.getWorkOrders().catch(() => [] as Raw[]),
    ProductionOrphanService.getWorkCenters().catch(() => [] as Raw[]),
    ProductionPlanningWiring.productionSchedules.get(id).catch(() => null) as Promise<Raw | null>,
  ]);
  const byKey = new Map<string, Raw>();
  for (const o of orders as Raw[]) {
    byKey.set(String(o.workOrderNumber), o);
    byKey.set(String(o.id), o);
  }

  let form: ScheduleForm;
  if (schedule?.id) {
    form = {
      kind: 'schedule',
      id: String(schedule.id),
      scheduleId: schedule.scheduleNumber ?? '',
      period: schedule.name ?? '',
      startDate: day(schedule.startDate),
      endDate: day(schedule.endDate),
      status: schedule.status ?? 'draft',
      schedulingMethod: '',
      workOrders: (Array.isArray(schedule.scheduleItems) ? schedule.scheduleItems : []).map((it: Raw) => fromItem(it, byKey)),
      constraints: [],
    };
  } else {
    const line = ((await ProductionOrphanService.getScheduleLines()) as Raw[]).find((l) => String(l?.id) === id);
    if (!line) return null;
    const own = fromItem(
      {
        workOrderId: line.workOrderId, itemName: line.productName, itemCode: line.productCode, quantity: line.quantity ?? undefined,
        startTime: line.plannedStart, endTime: line.plannedEnd, workCenter: line.workCenter, priority: line.priority ?? undefined, status: line.status,
      },
      byKey,
    );
    delete own.stored;
    form = {
      kind: 'line',
      id,
      scheduleId: line.scheduleCode ?? '',
      period: line.planningPeriod ?? '',
      startDate: day(line.plannedStart),
      endDate: day(line.plannedEnd),
      status: line.status ?? 'scheduled',
      schedulingMethod: line.schedulingMethod ?? '',
      workOrders: Array.isArray(line.workOrders) && line.workOrders.length ? line.workOrders : [own],
      constraints: Array.isArray(line.constraints) ? line.constraints : [],
    };
  }
  const used = new Set(form.workOrders.map((w) => w.id));
  return {
    form,
    centers: (centerRows as Raw[]).map((c) => ({
      id: String(c.id),
      name: c.workCenterCode ?? c.workCenterName ?? '',
      hoursPerDay: Number(c.availableCapacityHoursPerDay) || Number(c.workingHoursPerDay) || 8,
    })),
    available: (orders as Raw[])
      .filter((o) => /^(released|in progress)$/i.test(String(o.status)) && !used.has(String(o.workOrderNumber)))
      .map(fromOrder),
  };
}

/** What a save sends for each kind of record. */
export function scheduleBody(f: ScheduleForm): Raw {
  if (f.kind === 'schedule')
    return {
      startDate: f.startDate,
      endDate: `${f.endDate}T23:59:59`,
      scheduleItems: f.workOrders.map(toItem),
      totalWorkOrders: f.workOrders.length,
      totalScheduledHours: f.workOrders.reduce((sum, w) => sum + (Number(w.estimatedHours) || 0), 0),
    };
  const only = f.workOrders.length === 1 ? f.workOrders[0] : null;
  return {
    planningPeriod: f.period,
    // A line with one work order runs when that order runs.
    plannedStart: (only?.startDate || f.startDate).replace('T', ' '),
    plannedEnd: (only?.endDate || f.endDate).replace('T', ' '),
    ...(only?.workCenter ? { workCenter: only.workCenter } : {}),
    schedulingMethod: f.schedulingMethod,
    workOrders: f.workOrders,
    workOrderIds: f.workOrders.map((w) => w.id),
    constraints: f.constraints,
  };
}

export const saveScheduleForm = (f: ScheduleForm) =>
  f.kind === 'schedule'
    ? ProductionPlanningWiring.productionSchedules.update(f.id, scheduleBody(f))
    : ProductionOrphanService.updateScheduleLine(f.id, scheduleBody(f));

export const publishScheduleForm = (f: ScheduleForm) =>
  f.kind === 'schedule' ? ProductionOrphanService.publishProductionSchedule(f.id) : ProductionOrphanService.publishScheduleLines([f.id]);
