'use client';

import HandoverBoard from '@/components/sales/handover/HandoverBoard';

export default function SalesHandoverPage() {
  return (
    <div>
      <HandoverBoard
        title="Sales-to-Project Handover"
        subtitle="Approved orders handed to the project execution team with their document package"
        statuses={['Pending', 'Submitted', 'Rejected', 'Accepted']}
        emptyText="No handovers yet. Start one from an approved order."
        showFilter
      />
      <div className="mx-3 mb-3 bg-blue-50 border border-blue-200 rounded-lg p-3 text-sm text-blue-800">
        Sales attaches the contract or PO, accepted quotation, BOQ, drawings, specifications and site contacts, then
        submits. The project team accepts, which creates the project and releases the order to production, or sends it
        back with what must change.
      </div>
    </div>
  );
}
