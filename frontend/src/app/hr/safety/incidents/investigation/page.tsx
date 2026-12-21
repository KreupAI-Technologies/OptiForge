'use client';

import IncidentsBoard from '@/components/hr/safety/IncidentsBoard';

export default function IncidentInvestigationPage() {
  return (
    <IncidentsBoard
      title="Incident Investigation"
      subtitle="Assign investigators, record root causes and corrective / preventive actions, and close incidents once every action is done"
      statuses={['reported', 'investigating', 'action-pending']}
    />
  );
}
