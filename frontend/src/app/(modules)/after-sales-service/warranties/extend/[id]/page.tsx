'use client';

import { useParams } from 'next/navigation';
import { WarrantyDetail } from '@/components/after-sales-service/warranty/WarrantyDetail';

export default function WarrantyExtendPage() {
  const params = useParams();
  const id = String(params?.id ?? '');
  return (
    <div className="p-3">
      <WarrantyDetail id={id} initialAction="extend" />
    </div>
  );
}
