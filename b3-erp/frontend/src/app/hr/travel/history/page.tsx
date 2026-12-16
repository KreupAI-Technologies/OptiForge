'use client';

import TripsBoard from '@/components/hr/expenses/TripsBoard';

export default function Page() {
  return <TripsBoard title="Travel History" subtitle="Completed and cancelled trips." statuses={["completed", "cancelled"]} allowNew={false} />;
}
