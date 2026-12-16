'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { RoutePlanner } from '@/components/after-sales-service/field/RoutePlanner';

function Tracking() {
  const params = useSearchParams();
  return <RoutePlanner initialTechnician={params?.get('technician')} initialDate={params?.get('date')} />;
}

export default function FieldServiceTrackingPage() {
  return (
    <div className="p-4 bg-gray-50 min-h-screen">
      <Suspense fallback={null}>
        <Tracking />
      </Suspense>
    </div>
  );
}
