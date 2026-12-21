'use client';

import { ClaimsBoard } from '@/components/after-sales-service/warranty/ClaimsBoard';

export default function ClaimApprovalsPage() {
  return (
    <div className="p-4 bg-gray-50 min-h-screen">
      <ClaimsBoard approvals />
    </div>
  );
}
