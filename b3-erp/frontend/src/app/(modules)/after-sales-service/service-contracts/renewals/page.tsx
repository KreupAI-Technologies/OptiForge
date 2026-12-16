'use client';

import { ContractsBoard } from '@/components/after-sales-service/contracts/ContractsBoard';

export default function ContractRenewalsPage() {
  return (
    <div className="p-4 bg-gray-50 min-h-screen">
      <ContractsBoard preset="renewals" />
    </div>
  );
}
