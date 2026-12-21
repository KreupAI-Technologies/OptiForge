'use client';

import WellnessBoard from '@/components/hr/safety/WellnessBoard';

export default function OccupationalHealthPage() {
  return (
    <WellnessBoard
      view="occupational"
      title="Occupational Health Monitoring"
      subtitle="Workplace exposure measurements against their limits; exceedances stay open until a control action is recorded"
    />
  );
}
