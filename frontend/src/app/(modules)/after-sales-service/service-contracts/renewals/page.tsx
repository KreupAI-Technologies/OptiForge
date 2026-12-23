'use client';

import { ContractsBoard } from '@/components/after-sales-service/contracts/ContractsBoard';

export default function ContractRenewalsPage() {
  return (
    <div className="p-3">
      <ContractsBoard preset="renewals" />
    </div>
  );
}
