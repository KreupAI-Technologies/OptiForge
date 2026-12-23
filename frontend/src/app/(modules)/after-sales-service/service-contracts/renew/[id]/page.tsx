'use client';

import { useParams } from 'next/navigation';
import { ContractDetail } from '@/components/after-sales-service/contracts/ContractDetail';

export default function ContractRenewPage() {
  const params = useParams();
  const id = String(params?.id ?? '');
  return (
    <div className="p-3">
      <ContractDetail id={id} initialAction="renew" />
    </div>
  );
}
