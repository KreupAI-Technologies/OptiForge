'use client';

import { ContractsBoard } from '@/components/after-sales-service/contracts/ContractsBoard';

export default function ActiveContractsPage() {
  return (
    <div className="p-4 bg-gray-50 min-h-screen">
      <ContractsBoard preset="active" />
    </div>
  );
}
