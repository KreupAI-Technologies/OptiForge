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
    <div className="p-3">
      <Suspense fallback={null}>
        <AddFieldJob />
      </Suspense>
    </div>
  );
}
