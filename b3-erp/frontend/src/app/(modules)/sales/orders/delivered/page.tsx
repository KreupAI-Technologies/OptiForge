'use client';

import OrdersByStatus from '@/components/sales/OrdersByStatus';

export default function DeliveredOrdersPage() {
  return (
    <OrdersByStatus
      title="Delivered Orders"
      subtitle="Delivered orders; bill them and close them"
      statuses={['delivered', 'completed']}
      emptyText="No delivered orders yet."
      showShipping
    />
  );
}
