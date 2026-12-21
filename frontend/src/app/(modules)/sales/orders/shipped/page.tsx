'use client';

import OrdersByStatus from '@/components/sales/OrdersByStatus';

export default function ShippedOrdersPage() {
  return (
    <OrdersByStatus
      title="Shipped Orders"
      subtitle="Orders in transit; confirm delivery when the customer receives them"
      statuses={['shipped']}
      emptyText="No orders are in transit."
      showShipping
    />
  );
}
