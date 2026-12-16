'use client';

import IncidentsBoard from '@/components/hr/safety/IncidentsBoard';

export default function NearMissPage() {
  return (
    <IncidentsBoard
      title="Near Miss Reports"
      subtitle="Near misses are investigated like incidents so the cause is fixed before someone is hurt"
      type="near-miss"
    />
  );
}
