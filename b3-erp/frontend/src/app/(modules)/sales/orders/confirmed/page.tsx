'use client';

import OrdersByStatus from '@/components/sales/OrdersByStatus';

export default function ConfirmedOrdersPage() {
  return (
    <OrdersByStatus
      title="Confirmed Orders"
      subtitle="Confirmed and approved orders waiting to start production"
      statuses={['confirmed', 'approved', 'handover_pending', 'handover_accepted']}
      emptyText="No confirmed orders are waiting for production."
    />
  );
}
