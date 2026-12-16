'use client';

import HandoverBoard from '@/components/sales/handover/HandoverBoard';

export default function AcceptedHandoverPage() {
  return (
    <HandoverBoard
      title="Accepted Handovers"
      subtitle="Handovers the project team accepted, with the project each one created"
      statuses={['Accepted']}
      emptyText="No accepted handovers yet."
    />
  );
}
