'use client'

import { ApprovalInbox } from '@/components/cpq/ApprovalInbox'

export default function CPQContractsApprovalsPage() {
  return (
    <ApprovalInbox
      categories={['contract', 'legal', 'executive']}
      title="Contract Approvals"
      subtitle="Contracts submitted for approval; deciding here approves or rejects the contract"
    />
  )
}
