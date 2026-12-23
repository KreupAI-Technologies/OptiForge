'use client';

import { useParams } from 'next/navigation';
import { ServiceRequestDetail } from '@/components/after-sales-service/requests/ServiceRequestDetail';

export default function ServiceRequestViewPage() {
  const params = useParams();
  return (
    <div className="p-3">
      <ServiceRequestDetail id={String(params?.id ?? '')} />
    </div>
  );
}
