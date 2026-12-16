'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { ServiceRequestForm } from '@/components/after-sales-service/requests/ServiceRequestForm';

function Form() {
  const params = useSearchParams();
  return <ServiceRequestForm presetCustomerId={params.get('customerId')} />;
}

export default function AddServiceRequestPage() {
  return (
    <div className="p-4 bg-gray-50 min-h-screen">
      <Suspense fallback={<p className="text-sm text-gray-500">Loading…</p>}>
        <Form />
      </Suspense>
    </div>
  );
}
