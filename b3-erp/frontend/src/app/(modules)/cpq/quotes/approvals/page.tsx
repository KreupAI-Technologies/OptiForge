'use client'

import { ApprovalInbox } from '@/components/cpq/ApprovalInbox'

export default function CPQQuoteApprovalsPage() {
  return (
    <ApprovalInbox
      categories={['quote', 'discount']}
      title="Quote Approvals"
      subtitle="Quotes over the company's value or discount thresholds; deciding here approves or rejects the quote"
    />
  )
}
