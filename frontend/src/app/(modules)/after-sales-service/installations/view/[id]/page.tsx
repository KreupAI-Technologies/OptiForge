'use client';

import { useParams } from 'next/navigation';
import { InstallationDetail } from '@/components/after-sales-service/installations/InstallationDetail';

export default function InstallationViewPage() {
  const params = useParams();
  const id = String(params?.id ?? '');
  return (
    <div className="p-3">
      <InstallationDetail id={id} />
    </div>
  );
}
