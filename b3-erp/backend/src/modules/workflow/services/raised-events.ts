import { WorkflowEventType } from '../events/event-types';

/**
 * Events that business code actually raises today, and the call that raises
 * each one. Only these are offered to automation rules (and webhooks): a rule on an
 * event nobody emits would never fire. The unit spec checks every `source` call
 * still exists, so this list can't silently go stale; add an entry when a
 * module starts emitting a new event.
 */
export const RAISED_EVENTS: Array<{ value: WorkflowEventType; source: string }> = [
  { value: WorkflowEventType.RFP_CREATED, source: 'eventBus.emitRFPCreated(' },
  { value: WorkflowEventType.RFP_APPROVED, source: 'eventBus.emitRFPApproved(' },
  { value: WorkflowEventType.ORDER_CREATED, source: 'WorkflowEventType.ORDER_CREATED, {' },
  { value: WorkflowEventType.WORK_ORDER_CREATED, source: 'eventBus.emitWorkOrderCreated(' },
  { value: WorkflowEventType.WORK_ORDER_RELEASED, source: 'eventBus.emitWorkOrderReleased(' },
  { value: WorkflowEventType.WORK_ORDER_STARTED, source: 'eventBus.emitWorkOrderStarted(' },
  { value: WorkflowEventType.WORK_ORDER_COMPLETED, source: 'eventBus.emitWorkOrderCompleted(' },
  { value: WorkflowEventType.STOCK_RESERVED, source: 'eventBus.emitStockReserved(' },
  { value: WorkflowEventType.STOCK_LOW, source: 'eventBus.emitStockLow(' },
  { value: WorkflowEventType.STOCK_OUT, source: 'eventBus.emitStockOut(' },
  { value: WorkflowEventType.RESERVATION_SHORTAGE, source: 'eventBus.emitReservationShortage(' },
  {
    value: WorkflowEventType.PURCHASE_ORDER_CREATED,
    source: 'this.announcePO(WorkflowEventType.PURCHASE_ORDER_CREATED',
  },
  {
    value: WorkflowEventType.PURCHASE_ORDER_SENT,
    source: 'this.announcePO(WorkflowEventType.PURCHASE_ORDER_SENT',
  },
  { value: WorkflowEventType.GOODS_RECEIVED, source: 'eventBus.emitGoodsReceived(' },
  { value: WorkflowEventType.INSPECTION_PASSED, source: 'eventBus.emitInspectionPassed(' },
  { value: WorkflowEventType.INSPECTION_FAILED, source: 'eventBus.emitInspectionFailed(' },
  {
    value: WorkflowEventType.INVOICE_CREATED,
    source: 'this.announceInvoice(WorkflowEventType.INVOICE_CREATED',
  },
  {
    value: WorkflowEventType.INVOICE_SENT,
    source: 'this.announceInvoice(WorkflowEventType.INVOICE_SENT',
  },
  {
    value: WorkflowEventType.PAYMENT_RECEIVED,
    source: 'announceEvent(this.events, WorkflowEventType.PAYMENT_RECEIVED',
  },
  {
    value: WorkflowEventType.PAYMENT_OVERDUE,
    source: 'announceEvent(this.events, WorkflowEventType.PAYMENT_OVERDUE',
  },
  {
    value: WorkflowEventType.SHIPMENT_DISPATCHED,
    source: 'this.announce(WorkflowEventType.SHIPMENT_DISPATCHED',
  },
  {
    value: WorkflowEventType.SHIPMENT_DELIVERED,
    source: 'this.announce(WorkflowEventType.SHIPMENT_DELIVERED',
  },
  {
    value: WorkflowEventType.PROJECT_CREATED,
    source: 'this.announce(WorkflowEventType.PROJECT_CREATED',
  },
  { value: WorkflowEventType.PROJECT_STATUS_CHANGED, source: 'this.statusChanged(' },
];

export function raisedEventTypes(): Array<{ value: string; group: string }> {
  return RAISED_EVENTS.map(({ value }) => ({
    value,
    group: value.replace(/^workflow\./, '').split(/[._]/)[0],
  })).sort((a, b) => a.value.localeCompare(b.value));
}
