'use client';

import PpeBoard from '@/components/hr/safety/PpeBoard';

export default function PPETrackingPage() {
  return (
    <PpeBoard
      view="tracking"
      title="PPE Tracking"
      subtitle="PPE with employees: condition checks, replacement due dates, returns, replacements and losses"
    />
  );
}
