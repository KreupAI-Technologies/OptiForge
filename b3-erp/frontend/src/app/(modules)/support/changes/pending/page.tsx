'use client'

import { ChangeBoard } from '@/components/support/changes/ChangeWidgets'

export default function PendingChanges() {
  return (
    <ChangeBoard
      title="Pending Approval"
      subtitle="Change requests waiting for a decision"
      statuses={['submitted', 'assessment', 'approval']}
      emptyText="No change is waiting for approval."
      showRequest={false}
    />
  )
}
