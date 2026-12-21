'use client'

import { ChangeBoard } from '@/components/support/changes/ChangeWidgets'

export default function ChangeManagement() {
  return (
    <ChangeBoard
      title="Change Management"
      subtitle="Every change request, from draft through approval, implementation and review"
      statusFilters={[
        { label: 'Draft', statuses: ['draft'] },
        { label: 'Pending Approval', statuses: ['submitted', 'assessment', 'approval'] },
        { label: 'Scheduled', statuses: ['scheduled'] },
        { label: 'In Progress', statuses: ['implementing'] },
        { label: 'On Hold', statuses: ['on_hold'] },
        { label: 'Awaiting Review', statuses: ['review'] },
        { label: 'Closed', statuses: ['closed'] },
        { label: 'Rejected / Cancelled', statuses: ['rejected', 'cancelled'] },
      ]}
      emptyText="No change requests yet."
    />
  )
}
