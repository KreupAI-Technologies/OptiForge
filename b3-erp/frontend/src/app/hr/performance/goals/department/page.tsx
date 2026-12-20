'use client';

import { GoalsBoard } from '@/components/hr/performance/GoalsBoard';

export default function Page() {
  return (
    <GoalsBoard
      scope="department"
      title="Department Goals"
      subtitle="Goals set at department level."
      emptyText="No department goals yet."
    />
  );
}
