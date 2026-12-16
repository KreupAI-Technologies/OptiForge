'use client';

import InspectionsBoard from '@/components/hr/safety/InspectionsBoard';

export default function AuditFindingsPage() {
  return <InspectionsBoard view="findings" title="Audit Findings" subtitle="Every finding from inspections: owners record the correction, someone else verifies and closes it" />;
}
