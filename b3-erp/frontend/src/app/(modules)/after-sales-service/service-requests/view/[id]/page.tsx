'use client';

import { useParams } from 'next/navigation';
import { ServiceRequestDetail } from '@/components/after-sales-service/requests/ServiceRequestDetail';

export default function ServiceRequestViewPage() {
  const params = useParams();
  return (
    <div className="p-4 bg-gray-50 min-h-screen">
      <ServiceRequestDetail id={String(params?.id ?? '')} />
    </div>
  );
}
