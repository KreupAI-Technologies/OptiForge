'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { ContractForm } from '@/components/after-sales-service/contracts/ContractForm';
import { contractService, ServiceContract } from '@/services/service-contract.service';

export default function EditContractPage() {
  const params = useParams();
  const id = String(params?.id ?? '');
  const [c, setC] = useState<ServiceContract | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    contractService.get(id).then(setC).catch((e) => setError(e.message));
  }, [id]);
  return (
    <div className="p-4 bg-gray-50 min-h-screen">
      {error && <p className="text-red-600">{error}</p>}
      {c && <ContractForm existing={c} />}
    </div>
  );
}
