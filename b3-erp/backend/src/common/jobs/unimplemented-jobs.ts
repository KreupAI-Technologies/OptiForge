/**
 * Workflow steps the code queues but no processor handles: Bull would fail
 * each one three times and keep it forever. JobsService skips them with a
 * warning instead. Remove a name here when its @Process handler is written;
 * a unit test keeps this list equal to the queued names without a handler.
 */
export const UNIMPLEMENTED_JOBS: ReadonlySet<string> = new Set([
  'check-affected-work-orders',
  'check-order-completion',
  'check-purchase-order-completion',
  'create-goods-receipt-inspection',
  'create-invoice-for-order',
  'create-ncr-from-inspection',
  'create-production-inspection',
  'create-purchase-request-for-reorder',
  'create-shipment-for-order',
  'expedite-pending-purchase-orders',
  'quarantine-failed-inspection',
  'release-inspected-inventory',
  'release-waiting-reservations',
  'schedule-po-delivery-tracking',
  'send-purchase-order-to-vendor',
  'update-inventory-from-receipt',
]);
