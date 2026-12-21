'use client';

import EmergencyBoard from '@/components/hr/safety/EmergencyBoard';

export default function EvacuationDrillsPage() {
  return (
    <EmergencyBoard
      view="drills"
      title="Evacuation Drills & Exercises"
      subtitle="Schedule drills, record participation, evacuation time and rating, and close each observation"
    />
  );
}
