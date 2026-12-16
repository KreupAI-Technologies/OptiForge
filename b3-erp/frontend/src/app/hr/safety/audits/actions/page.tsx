'use client';

import InspectionsBoard from '@/components/hr/safety/InspectionsBoard';

export default function CorrectiveActionsPage() {
  return <InspectionsBoard view="verification" title="Corrective Action Verification" subtitle="Corrections waiting to be checked: verify and close, or reopen with a reason" />;
}
