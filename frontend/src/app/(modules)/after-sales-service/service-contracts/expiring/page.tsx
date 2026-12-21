'use client';

import { ContractsBoard } from '@/components/after-sales-service/contracts/ContractsBoard';

export default function ExpiringContractsPage() {
  return (
    <div className="p-4 bg-gray-50 min-h-screen">
      <ContractsBoard preset="expiring" />
    </div>
  );
}
