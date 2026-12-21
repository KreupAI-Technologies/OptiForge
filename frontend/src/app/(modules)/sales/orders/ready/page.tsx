'use client';

import OrdersByStatus from '@/components/sales/OrdersByStatus';

export default function ReadyOrdersPage() {
  return (
    <OrdersByStatus
      title="Ready for Dispatch"
      subtitle="Finished orders waiting to ship; record the carrier and tracking number"
      statuses={['ready_for_dispatch']}
      emptyText="No orders are waiting to ship."
    />
  );
}
