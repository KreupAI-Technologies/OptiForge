'use client';

import WellnessBoard from '@/components/hr/safety/WellnessBoard';

export default function HealthCheckupsPage() {
  return (
    <WellnessBoard
      view="checkups"
      title="Health Checkups"
      subtitle="Pre-employment, annual and exposure-based medicals: fitness results, restrictions and next due dates"
    />
  );
}
