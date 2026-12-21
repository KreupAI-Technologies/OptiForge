'use client'

import { ApprovalInbox } from '@/components/cpq/ApprovalInbox'

/**
 * Discount approvals: quotes whose discount crosses the CPQ settings
 * threshold open a 'discount' item when submitted; deciding it approves or
 * rejects the quote.
 */
export default function DiscountApprovalWorkflowPage() {
  return (
    <ApprovalInbox
      categories={['discount']}
      title="Discount Approvals"
      subtitle="Quotes waiting on a discount decision; approving here approves the quote"
    />
  )
}
