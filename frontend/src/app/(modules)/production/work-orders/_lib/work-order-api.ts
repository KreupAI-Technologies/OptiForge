// Work orders as the production screens show them, read from and acted on
// through the NestJS controller production/work-order. GAP-23.
import { ProductionPlanningWiring, asList } from '@/services/production/production-planning-wiring.service';

export type WorkOrderUiStatus =
  | 'draft'
  | 'planned'
  | 'released'
  | 'in_progress'
  | 'on_hold'
  | 'completed'
  | 'cancelled';

/** Backend status (Draft, Submitted, Released, In Progress, On Hold, Completed, Closed, Cancelled). */
export type WorkOrderBackendStatus =
  | 'Draft'
  | 'Submitted'
  | 'Released'
  | 'In Progress'
  | 'On Hold'
  | 'Completed'
  | 'Closed'
  | 'Cancelled';

export interface WorkOrderRow {
  id: string;
  woNumber: string;
  name: string;
  productId: string;
  productName: string;
  productCode: string;
  quantity: number;
  producedQuantity: number;
  acceptedQuantity: number;
  rejectedQuantity: number;
  scrapQuantity: number;
  unit: string;
  startDate: string;
  dueDate: string;
  actualStartDate: string;
  completionDate: string;
  status: WorkOrderUiStatus;
  rawStatus: WorkOrderBackendStatus;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  rawPriority: string;
  completionPercentage: number;
  workCenter: string;
  workCenterId: string;
  bomId: string;
  bomReference: string;
  routingId: string;
  routingReference: string;
  customer: string;
  salesOrder: string;
  notes: string;
  estimatedCost: number;
  actualCost: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

const UI_STATUS: Record<string, WorkOrderUiStatus> = {
  Draft: 'draft',
  Submitted: 'planned',
  Released: 'released',
  'In Progress': 'in_progress',
  'On Hold': 'on_hold',
  Completed: 'completed',
  Closed: 'completed',
  Cancelled: 'cancelled',
};

const UI_PRIORITY: Record<string, WorkOrderRow['priority']> = {
  Low: 'low',
  Normal: 'medium',
  Medium: 'medium',
  High: 'high',
  Urgent: 'urgent',
  Critical: 'urgent',
};

const day = (v: unknown) => (v ? String(v).slice(0, 10) : '');
const num = (v: unknown) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

export function mapWorkOrder(r: any): WorkOrderRow {
  const planned = num(r?.plannedQuantity);
  const produced = num(r?.producedQuantity);
  const rawStatus = (r?.status ?? 'Draft') as WorkOrderBackendStatus;
  return {
    id: String(r?.id ?? ''),
    woNumber: r?.workOrderNumber ?? '',
    name: r?.workOrderName ?? '',
    productId: r?.itemId ?? '',
    productName: r?.itemName ?? r?.workOrderName ?? '',
    productCode: r?.itemCode ?? '',
    quantity: planned,
    producedQuantity: produced,
    acceptedQuantity: num(r?.acceptedQuantity),
    rejectedQuantity: num(r?.rejectedQuantity),
    scrapQuantity: num(r?.scrapQuantity),
    unit: r?.uom ?? '',
    startDate: day(r?.plannedStartDate),
    dueDate: day(r?.plannedEndDate),
    actualStartDate: day(r?.actualStartDate),
    completionDate: day(r?.actualEndDate),
    status: UI_STATUS[rawStatus] ?? 'draft',
    rawStatus,
    priority: UI_PRIORITY[r?.priority] ?? 'medium',
    rawPriority: r?.priority ?? 'Normal',
    completionPercentage: Math.min(
      100,
      Math.round(num(r?.progressPercentage) || (planned > 0 ? (produced / planned) * 100 : 0)),
    ),
    workCenter: r?.workCenterName ?? r?.workCenterCode ?? '',
    workCenterId: r?.workCenterId ?? '',
    bomId: r?.bomId ?? '',
    bomReference: r?.bomCode ?? '',
    routingId: r?.routingId ?? '',
    routingReference: r?.routingCode ?? '',
    customer: r?.customerName ?? '',
    salesOrder: r?.salesOrderNumber ?? '',
    notes: r?.notes ?? '',
    estimatedCost: num(r?.estimatedTotalCost),
    actualCost: num(r?.actualTotalCost),
    createdBy: r?.createdBy ?? '',
    createdAt: r?.createdAt ? String(r.createdAt) : '',
    updatedAt: r?.updatedAt ? String(r.updatedAt) : '',
  };
}

export async function loadWorkOrders(): Promise<WorkOrderRow[]> {
  return asList(await ProductionPlanningWiring.workOrders.list()).map(mapWorkOrder);
}

export async function loadWorkOrder(id: string): Promise<WorkOrderRow> {
  return mapWorkOrder(await ProductionPlanningWiring.workOrders.get(id));
}

export type WorkOrderAction =
  | 'submit'
  | 'release'
  | 'start'
  | 'progress'
  | 'hold'
  | 'resume'
  | 'complete'
  | 'close'
  | 'cancel'
  | 'delete';

/** Actions the backend allows from each status (WorkOrderService). */
export const ACTIONS_BY_STATUS: Record<WorkOrderBackendStatus, WorkOrderAction[]> = {
  Draft: ['submit', 'cancel', 'delete'],
  Submitted: ['release', 'cancel'],
  Released: ['start', 'cancel'],
  'In Progress': ['progress', 'hold', 'complete', 'cancel'],
  'On Hold': ['resume', 'cancel'],
  Completed: ['close'],
  Closed: [],
  Cancelled: [],
};

export const ACTION_LABELS: Record<WorkOrderAction, string> = {
  submit: 'Submit',
  release: 'Release',
  start: 'Start',
  progress: 'Record Output',
  hold: 'Hold',
  resume: 'Resume',
  complete: 'Complete',
  close: 'Close',
  cancel: 'Cancel',
  delete: 'Delete',
};

/**
 * Runs one lifecycle action. Asks the user for the inputs some actions need
 * (output quantity, hold or cancel reason); returns false when they back out.
 */
export async function runWorkOrderAction(wo: Pick<WorkOrderRow, 'id' | 'woNumber' | 'producedQuantity' | 'quantity'>, action: WorkOrderAction): Promise<boolean> {
  const api = ProductionPlanningWiring.workOrders;
  switch (action) {
    case 'submit':
      await api.submit(wo.id);
      return true;
    case 'release':
      await api.release(wo.id);
      return true;
    case 'start':
      await api.start(wo.id);
      return true;
    case 'resume':
      await api.resume(wo.id);
      return true;
    case 'complete':
      if (!window.confirm(`Complete work order ${wo.woNumber}?`)) return false;
      await api.complete(wo.id);
      return true;
    case 'close':
      await api.close(wo.id);
      return true;
    case 'progress': {
      const answer = window.prompt(
        `Total quantity produced so far on ${wo.woNumber} (planned ${wo.quantity})`,
        String(wo.producedQuantity ?? 0),
      );
      if (answer === null) return false;
      const qty = Number(answer);
      if (!Number.isFinite(qty) || qty < 0) throw new Error('Enter a quantity of zero or more');
      await api.progress(wo.id, { producedQuantity: qty });
      return true;
    }
    case 'hold': {
      const reason = window.prompt(`Why is ${wo.woNumber} going on hold?`);
      if (reason === null) return false;
      await api.hold(wo.id, reason || undefined);
      return true;
    }
    case 'cancel': {
      const reason = window.prompt(`Reason for cancelling ${wo.woNumber}?`);
      if (!reason) return false;
      await api.cancel(wo.id, reason);
      return true;
    }
    case 'delete':
      if (!window.confirm(`Delete draft work order ${wo.woNumber}? This cannot be undone.`)) return false;
      await api.remove(wo.id);
      return true;
  }
}
