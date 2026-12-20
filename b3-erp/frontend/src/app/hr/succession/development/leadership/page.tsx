'use client';

import { Award } from 'lucide-react';
import { ActivityTypeBoard } from '@/components/hr/succession/ActivityTypeBoard';

export default function Page() {
  return (
    <ActivityTypeBoard
      type="leadership_program"
      title="Leadership Programs"
      icon={Award}
      groupBy="title"
      groupLabel="Program"
      description="Leadership program places on employees' development plans, grouped by program name, with each participant's status."
    />
  );
}
