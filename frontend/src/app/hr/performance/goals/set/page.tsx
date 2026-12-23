'use client';

import { useState } from 'react';
import { GoalSetForm, GoalsBoard } from '@/components/hr/performance/GoalsBoard';

export default function SetGoalsPage() {
  const [version, setVersion] = useState(0);
  return (
    <div className="p-3 space-y-2">
      <GoalSetForm onSaved={() => setVersion((v) => v + 1)} />
      <GoalsBoard
        key={version}
        scope="all"
        hideSetLink
        title="All goals"
        subtitle="Every individual, team and department goal."
        emptyText="No goals yet. Set the first one above."
      />
    </div>
  );
}
