'use client';

import ManagementBoard from '@/components/hr/safety/ManagementBoard';

export default function SafetyTrainingPage() {
  return (
    <ManagementBoard
      view="training"
      title="Safety Training Records"
      subtitle="Schedule safety training per employee, record pass or fail and track certificate expiry"
    />
  );
}
