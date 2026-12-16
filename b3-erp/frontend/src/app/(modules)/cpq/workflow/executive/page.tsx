'use client'

import { ApprovalInbox } from '@/components/cpq/ApprovalInbox'
import type { RaiseReviewConfig } from '@/components/cpq/RaiseReviewDialog'

const raise: RaiseReviewConfig = {
  category: 'executive',
  buttonLabel: 'Request executive sign-off',
  recordTypes: ['quote', 'contract'],
  reviewTypes: [
    { value: 'strategic-deal', label: 'Strategic deal' },
    { value: 'high-value', label: 'High value' },
    { value: 'international', label: 'International' },
    { value: 'non-standard', label: 'Non-standard terms' },
  ],
}

/** Executive sign-offs, plus any approval escalated to a higher approver. */
export default function ExecutiveApprovalWorkflowPage() {
  return (
    <ApprovalInbox
      categories={['executive']}
      include={(item) => item.status === 'escalated'}
      title="Executive Approvals"
      subtitle="Executive sign-offs and escalated approvals"
      raise={raise}
    />
  )
}
