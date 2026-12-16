'use client';

import RiskBoard from '@/components/hr/safety/RiskBoard';

export default function RiskRegisterPage() {
  return (
    <RiskBoard
      view="register"
      title="Risk Register (HIRA)"
      subtitle="Initial and residual risk per hazard; a hazard closes only when residual risk is Low or Medium, by someone other than the assessor"
    />
  );
}
