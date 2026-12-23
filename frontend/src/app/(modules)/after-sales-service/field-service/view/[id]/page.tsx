'use client';

import { useParams } from 'next/navigation';
import { FieldJobDetail } from '@/components/after-sales-service/field/FieldJobDetail';

export default function FieldServiceViewPage() {
  const params = useParams();
  return (
    <div className="p-3">
      <FieldJobDetail id={String(params?.id ?? '')} />
    </div>
  );
}
