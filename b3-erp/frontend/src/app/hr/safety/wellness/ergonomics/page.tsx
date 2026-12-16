'use client';

import WellnessBoard from '@/components/hr/safety/WellnessBoard';

export default function ErgonomicsPage() {
  return (
    <WellnessBoard
      view="ergonomics"
      title="Ergonomic Assessments"
      subtitle="Workstation assessments scored for risk, with recommendations closed one by one"
    />
  );
}
