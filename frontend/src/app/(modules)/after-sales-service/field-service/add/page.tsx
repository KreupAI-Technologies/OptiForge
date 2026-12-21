'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { FieldJobForm } from '@/components/after-sales-service/field/FieldJobForm';

function AddFieldJob() {
  const params = useSearchParams();
  return <FieldJobForm presetRequestId={params?.get('serviceRequestId')} />;
}

export default function FieldServiceAddPage() {
  return (
    <div className="p-4 bg-gray-50 min-h-screen">
      <Suspense fallback={null}>
        <AddFieldJob />
      </Suspense>
    </div>
  );
}
