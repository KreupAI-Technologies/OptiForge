'use client'

import { ApprovalInbox } from '@/components/cpq/ApprovalInbox'
import type { RaiseReviewConfig } from '@/components/cpq/RaiseReviewDialog'

const raise: RaiseReviewConfig = {
  category: 'legal',
  buttonLabel: 'Request legal review',
  recordTypes: ['contract'],
  reviewTypes: [
    { value: 'contract', label: 'Contract terms' },
    { value: 'nda', label: 'NDA' },
    { value: 'amendment', label: 'Amendment' },
    { value: 'clause', label: 'Non-standard clause' },
  ],
}

/**
 * Legal reviews of contracts, plus contract approvals. A legal review is a
 * recorded sign-off; a contract approval item approves the contract itself.
 */
export default function LegalApprovalWorkflowPage() {
  return (
    <ApprovalInbox
      categories={['legal', 'contract']}
      title="Legal Review"
      subtitle="Legal sign-offs and contract approvals"
      raise={raise}
    />
  )
}
