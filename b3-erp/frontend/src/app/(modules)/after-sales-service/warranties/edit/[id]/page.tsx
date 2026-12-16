'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { WarrantyForm } from '@/components/after-sales-service/warranty/WarrantyForm';
import { Warranty, warrantyService } from '@/services/warranty.service';

export default function EditWarrantyPage() {
  const params = useParams();
  const id = String(params?.id ?? '');
  const [w, setW] = useState<Warranty | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    warrantyService.get(id).then(setW).catch((e) => setError(e.message));
  }, [id]);
  return (
    <div className="p-4 bg-gray-50 min-h-screen">
      {error && <p className="text-red-600">{error}</p>}
      {w && <WarrantyForm existing={w} />}
    </div>
  );
}
