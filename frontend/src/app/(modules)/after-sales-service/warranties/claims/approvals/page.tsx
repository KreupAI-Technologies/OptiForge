'use client';

import { ClaimsBoard } from '@/components/after-sales-service/warranty/ClaimsBoard';

export default function ClaimApprovalsPage() {
  return (
    <div className="p-3">
      <ClaimsBoard approvals />
    </div>
  );
}
