'use client';

import { ContractsBoard } from '@/components/after-sales-service/contracts/ContractsBoard';

export default function ServiceContractsPage() {
  return (
    <div className="p-3">
      <ContractsBoard preset="all" />
    </div>
  );
}
