'use client'

import { ChangeBoard } from '@/components/support/changes/ChangeWidgets'

export default function EmergencyChanges() {
  return (
    <ChangeBoard
      title="Emergency Changes"
      subtitle="Expedited changes; each still needs approval and a post-implementation review"
      changeType="emergency"
      statusFilters={[
        { label: 'Pending Approval', statuses: ['submitted', 'assessment', 'approval'] },
        { label: 'Scheduled / In Progress', statuses: ['scheduled', 'implementing', 'on_hold'] },
        { label: 'Awaiting Review', statuses: ['review'] },
        { label: 'Closed', statuses: ['closed'] },
      ]}
      emptyText="No emergency changes."
    />
  )
}
