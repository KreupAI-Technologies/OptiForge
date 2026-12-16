'use client';

import { useParams } from 'next/navigation';
import { InstallationDetail } from '@/components/after-sales-service/installations/InstallationDetail';

export default function InstallationViewPage() {
  const params = useParams();
  const id = String(params?.id ?? '');
  return (
    <div className="p-4 bg-gray-50 min-h-screen">
      <InstallationDetail id={id} />
    </div>
  );
}
