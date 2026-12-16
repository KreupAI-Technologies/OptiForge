'use client';

import ManagementBoard from '@/components/hr/safety/ManagementBoard';

export default function SafetyCommitteePage() {
  return (
    <ManagementBoard
      view="committee"
      title="Safety Committee"
      subtitle="Committee roster and terms, meetings with minutes, and the action items they raise"
    />
  );
}
