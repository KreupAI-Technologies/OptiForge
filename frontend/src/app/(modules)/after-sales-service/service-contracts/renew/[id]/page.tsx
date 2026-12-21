'use client';

import { useParams } from 'next/navigation';
import { ContractDetail } from '@/components/after-sales-service/contracts/ContractDetail';

export default function ContractRenewPage() {
  const params = useParams();
  const id = String(params?.id ?? '');
  return (
    <div className="p-4 bg-gray-50 min-h-screen">
      <ContractDetail id={id} initialAction="renew" />
    </div>
  );
}
