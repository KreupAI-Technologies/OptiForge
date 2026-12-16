'use client';

import InspectionsBoard from '@/components/hr/safety/InspectionsBoard';

export default function InspectionsPage() {
  return <InspectionsBoard view="inspections" title="Inspection Results" subtitle="Completed and cancelled inspections with their scores and the findings raised" />;
}
