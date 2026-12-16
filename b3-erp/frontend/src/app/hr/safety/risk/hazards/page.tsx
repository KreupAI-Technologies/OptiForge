'use client';

import RiskBoard from '@/components/hr/safety/RiskBoard';

export default function HazardIdentificationPage() {
  return (
    <RiskBoard
      view="hazards"
      title="Hazard Identification"
      subtitle="Record workplace hazards as they are found; each is numbered and goes for risk assessment"
    />
  );
}
