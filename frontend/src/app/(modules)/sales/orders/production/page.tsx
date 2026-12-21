'use client';

import OrdersByStatus from '@/components/sales/OrdersByStatus';

export default function ProductionOrdersPage() {
  return (
    <OrdersByStatus
      title="Orders in Production"
      subtitle="Orders being made; mark them ready when production finishes"
      statuses={['in_production']}
      emptyText="No orders are in production."
    />
  );
}
