'use client';

import { GoalsBoard } from '@/components/hr/performance/GoalsBoard';

export default function Page() {
  return (
    <GoalsBoard
      scope="mine"
      title="My Goals"
      subtitle="Goals you own, with progress and health."
      emptyText="You own no goals yet (or your login is not linked to an employee record)."
    />
  );
}
