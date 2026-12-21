'use client';

import { RefreshCw } from 'lucide-react';
import { ActivityTypeBoard } from '@/components/hr/succession/ActivityTypeBoard';

export default function Page() {
  return (
    <ActivityTypeBoard
      type="job_rotation"
      title="Job Rotation"
      icon={RefreshCw}
      description="Job rotation assignments recorded on employees' development plans: the rotation role, the host department and the dates."
    />
  );
}
