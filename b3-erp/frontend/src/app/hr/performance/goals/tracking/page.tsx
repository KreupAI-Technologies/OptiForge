'use client';

import { GoalsBoard } from '@/components/hr/performance/GoalsBoard';

export default function GoalTrackingPage() {
  return (
    <GoalsBoard
      scope="all"
      title="Goal Tracking"
      subtitle="Progress and health of every goal across the organization."
      emptyText="No goals yet."
    />
  );
}
