'use client';

import { useParams } from 'next/navigation';
import { WarrantyDetail } from '@/components/after-sales-service/warranty/WarrantyDetail';

export default function WarrantyViewPage() {
  const params = useParams();
  const id = String(params?.id ?? '');
  return (
    <div className="p-4 bg-gray-50 min-h-screen">
      <WarrantyDetail id={id} />
    </div>
  );
}
