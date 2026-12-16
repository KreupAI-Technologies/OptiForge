'use client';

import { useParams } from 'next/navigation';
import { FieldJobDetail } from '@/components/after-sales-service/field/FieldJobDetail';

export default function FieldServiceViewPage() {
  const params = useParams();
  return (
    <div className="p-4 bg-gray-50 min-h-screen">
      <FieldJobDetail id={String(params?.id ?? '')} />
    </div>
  );
}
