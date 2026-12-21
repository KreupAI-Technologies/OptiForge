'use client';

import RiskBoard from '@/components/hr/safety/RiskBoard';

export default function RiskEvaluationPage() {
  return (
    <RiskBoard
      view="evaluation"
      title="Risk Evaluation"
      subtitle="Assess hazards on the 5x5 severity x likelihood matrix and name a risk owner"
    />
  );
}
