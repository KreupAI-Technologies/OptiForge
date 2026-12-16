'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { InstallationForm } from '@/components/after-sales-service/installations/InstallationForm';
import { Installation, installations } from '@/services/installation.service';

export default function EditInstallationPage() {
  const params = useParams();
  const id = String(params?.id ?? '');
  const [inst, setInst] = useState<Installation | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    installations.get(id).then(setInst).catch((e) => setError(e.message));
  }, [id]);
  return (
    <div className="p-4 bg-gray-50 min-h-screen">
      {error && <p className="text-red-600">{error}</p>}
      {inst && !['pending', 'scheduled'].includes(inst.status) && (
        <p className="text-amber-700">Only installations that have not started can be edited.</p>
      )}
      {inst && ['pending', 'scheduled'].includes(inst.status) && <InstallationForm existing={inst} />}
    </div>
  );
}
