'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { FieldJobForm } from '@/components/after-sales-service/field/FieldJobForm';
import { FieldJob, fieldService } from '@/services/field-service.service';

export default function FieldServiceEditPage() {
  const params = useParams();
  const id = String(params?.id ?? '');
  const [job, setJob] = useState<FieldJob | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fieldService.get(id).then(setJob).catch((e) => setError(e.message));
  }, [id]);
  return (
    <div className="p-4 bg-gray-50 min-h-screen">
      {error && <p className="text-red-600">{error}</p>}
      {job && <FieldJobForm existing={job} />}
    </div>
  );
}
