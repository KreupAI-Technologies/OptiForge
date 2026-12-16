'use client';

import RiskBoard from '@/components/hr/safety/RiskBoard';

export default function RiskControlsPage() {
  return (
    <RiskBoard
      view="controls"
      title="Risk Controls"
      subtitle="Controls planned along the hierarchy of controls, with owners and due dates, marked in place when done"
    />
  );
}
