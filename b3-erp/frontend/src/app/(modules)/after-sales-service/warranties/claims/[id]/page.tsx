'use client';

import { useParams } from 'next/navigation';
import { ClaimDetail } from '@/components/after-sales-service/warranty/ClaimDetail';

export default function ClaimViewPage() {
  const params = useParams();
  const id = String(params?.id ?? '');
  return (
    <div className="p-4 bg-gray-50 min-h-screen">
      <ClaimDetail id={id} />
    </div>
  );
}
