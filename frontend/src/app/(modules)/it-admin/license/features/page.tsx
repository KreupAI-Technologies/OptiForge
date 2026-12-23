'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { ItAdminService, LicenceDto } from '@/services/it-admin.service';

export default function LicensedModulesPage() {
  const [licence, setLicence] = useState<LicenceDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    ItAdminService.getLicence()
      .then(setLicence)
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load the subscription'));
  }, []);

  return (
    <div className="p-3 max-w-[1200px] space-y-2">
      <div className="flex items-center gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Licensed Modules</h1>
          <p className="text-sm text-gray-600">
            Modules outside the subscription are refused for every user of the company. Administration, notifications and
            self-service are always included.
          </p>
        </div>
      </div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {licence && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {(licence.modules ?? []).map((m) => (
            <div key={m.code} className={`rounded-lg border p-3 ${m.included ? 'bg-white border-gray-200' : 'bg-gray-50 border-gray-200'}`}>
              <div className="flex items-center gap-2">
                {m.included ? <CheckCircle2 className="w-4 h-4 text-green-600" /> : <XCircle className="w-4 h-4 text-gray-400" />}
                <span className={`font-medium ${m.included ? 'text-gray-900' : 'text-gray-500'}`}>{m.name}</span>
                <span className={`ml-auto text-xs ${m.included ? 'text-green-700' : 'text-gray-500'}`}>
                  {m.included ? 'Included' : 'Not included'}
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-1">{m.covers}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
