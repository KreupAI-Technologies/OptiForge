'use client';

import { GoalsBoard } from '@/components/hr/performance/GoalsBoard';

export default function Page() {
  return (
    <GoalsBoard
      scope="team"
      title="Team Goals"
      subtitle="Goals set at team level."
      emptyText="No team goals yet."
    />
  );
}
