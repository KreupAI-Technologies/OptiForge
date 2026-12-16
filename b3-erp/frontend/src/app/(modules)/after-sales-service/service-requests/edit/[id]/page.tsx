'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { ServiceRequestForm } from '@/components/after-sales-service/requests/ServiceRequestForm';
import { afterSalesRequests, ServiceRequest } from '@/services/after-sales-requests.service';

export default function ServiceRequestEditPage() {
  const params = useParams();
  const id = String(params?.id ?? '');
  const [r, setR] = useState<ServiceRequest | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    afterSalesRequests.get(id).then(setR).catch((e) => setError(e.message));
  }, [id]);
  return (
    <div className="p-4 bg-gray-50 min-h-screen">
      {r ? <ServiceRequestForm existing={r} /> : <p className="text-sm text-gray-500">{error ?? 'Loading…'}</p>}
    </div>
  );
}
