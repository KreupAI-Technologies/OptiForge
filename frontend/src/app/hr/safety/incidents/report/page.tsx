'use client';

import IncidentsBoard from '@/components/hr/safety/IncidentsBoard';

export default function IncidentReportPage() {
  return (
    <IncidentsBoard
      title="Incident Reporting"
      subtitle="Report injuries, near misses, fires, spills and damage; each report is numbered and goes to the safety team for investigation"
      reportFirst
    />
  );
}
