'use client';

import { useEffect, useState } from 'react';
import { Building2 } from 'lucide-react';
import { apiClient } from '@/services/api/client';

interface CompanyOption {
  id: string;
  name: string;
}

interface ActiveCompany {
  companyId: string | null;
  company: CompanyOption | null;
  canSwitch: boolean;
  companies: CompanyOption[];
}

/**
 * System administrators choose which company they work in. The server keeps
 * the choice in a cookie and scopes every request to it; other users always
 * work in their own company, so nothing is shown for them.
 */
export default function CompanySwitcher() {
  const [state, setState] = useState<ActiveCompany | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiClient
      .get<ActiveCompany>('/auth/active-company')
      .then((res) => setState(res.data))
      .catch(() => setState(null));
  }, []);

  if (!state?.canSwitch) return null;

  const choose = async (companyId: string) => {
    setSaving(true);
    try {
      await apiClient.post('/auth/active-company', { companyId: companyId || null });
      // Every screen re-reads its data for the new company.
      window.location.reload();
    } finally {
      setSaving(false);
    }
  };

  return (
    <label className="hidden md:flex items-center gap-1.5 text-sm text-gray-700" title="Company you are working in">
      <Building2 className="h-4 w-4 text-gray-500" />
      <select
        aria-label="Active company"
        className="border border-gray-300 rounded-lg h-9 px-2 text-sm max-w-[200px]"
        value={state.companyId ?? ''}
        disabled={saving}
        onChange={(e) => choose(e.target.value)}
      >
        <option value="">All companies (no company selected)</option>
        {(state.companies ?? []).map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </label>
  );
}
