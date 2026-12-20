'use client';

import { Users } from 'lucide-react';
import { ActivityTypeBoard } from '@/components/hr/succession/ActivityTypeBoard';

export default function Page() {
  return (
    <ActivityTypeBoard
      type="mentoring"
      title="Mentoring Programs"
      icon={Users}
      groupBy="host"
      groupLabel="Mentor"
      description="Mentoring activities on employees' development plans, grouped by mentor (the activity's mentor, else the plan's mentor)."
    />
  );
}
