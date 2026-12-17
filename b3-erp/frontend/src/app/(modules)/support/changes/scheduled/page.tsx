'use client'

import { ChangeBoard } from '@/components/support/changes/ChangeWidgets'

export default function ScheduledChanges() {
  return (
    <ChangeBoard
      title="Scheduled Changes"
      subtitle="Approved changes, those being implemented, on hold or awaiting their review"
      statuses={['scheduled', 'implementing', 'on_hold', 'review']}
      statusFilters={[
        { label: 'Scheduled', statuses: ['scheduled'] },
        { label: 'In Progress', statuses: ['implementing'] },
        { label: 'On Hold', statuses: ['on_hold'] },
        { label: 'Awaiting Review', statuses: ['review'] },
      ]}
      emptyText="No change is scheduled."
    />
  )
}
