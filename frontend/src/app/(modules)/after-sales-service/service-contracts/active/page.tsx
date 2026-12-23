'use client';

import { ContractsBoard } from '@/components/after-sales-service/contracts/ContractsBoard';

export default function ActiveContractsPage() {
  return (
    <div className="p-3">
      <ContractsBoard preset="active" />
    </div>
  );
}
