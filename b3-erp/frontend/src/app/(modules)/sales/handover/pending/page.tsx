'use client';

import HandoverBoard from '@/components/sales/handover/HandoverBoard';

export default function PendingHandoverPage() {
  return (
    <HandoverBoard
      title="Pending Handovers"
      subtitle="Packages sales is preparing, waiting for the project team, or sent back for changes"
      statuses={['Pending', 'Submitted', 'Rejected']}
      emptyText="No pending handovers."
      showFilter
    />
  );
}
