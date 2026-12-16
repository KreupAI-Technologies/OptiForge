'use client';

import EmergencyBoard from '@/components/hr/safety/EmergencyBoard';

export default function EmergencyPlansPage() {
  return (
    <EmergencyBoard
      view="plans"
      title="Emergency Response Plans"
      subtitle="Plans per scenario: approved by someone other than the author, reviewed on a cycle and acknowledged by staff"
    />
  );
}
