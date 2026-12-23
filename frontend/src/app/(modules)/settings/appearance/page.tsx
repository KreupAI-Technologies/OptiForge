'use client';

import { useState } from 'react';
import PalettePicker from '@/components/layout/PalettePicker';
import { type Density, useUserPreference } from '@/contexts/UserPreferenceContext';

const DENSITIES: { value: Density; label: string; description: string }[] = [
  { value: 'compact', label: 'Compact', description: 'More rows on screen' },
  { value: 'comfortable', label: 'Comfortable', description: 'Taller table rows' },
];

type Status = 'idle' | 'saving' | 'saved' | 'failed';

/** Each change applies at once and is saved to the user's account. */
export default function AppearanceSettingsPage() {
  const { preferences, updateAppearance } = useUserPreference();
  const [status, setStatus] = useState<Status>('idle');

  const track = (saved: Promise<void>) => {
    setStatus('saving');
    saved.then(() => setStatus('saved')).catch(() => setStatus('failed'));
  };

  return (
    <div className="max-w-xl space-y-2 p-3">
      <div className="flex items-baseline justify-between">
        <h1 className="text-xl font-semibold text-gray-900">Appearance</h1>
        <p role="status" className={`text-xs ${status === 'failed' ? 'text-red-700' : 'text-gray-500'}`}>
          {status === 'saving' && 'Saving…'}
          {status === 'saved' && 'Saved'}
          {status === 'failed' && 'Kept on this device only: your account could not be updated.'}
        </p>
      </div>

      <section className="rounded-lg border border-gray-200 bg-white p-3">
        <h2 className="mb-2 text-sm font-semibold text-gray-900">Colours</h2>
        <PalettePicker onPick={track} />
      </section>

      <section className="rounded-lg border border-gray-200 bg-white p-3">
        <h2 className="mb-2 text-sm font-semibold text-gray-900">Table rows</h2>
        <div className="space-y-1">
          {DENSITIES.map((d) => (
            <label key={d.value} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 hover:bg-gray-50">
              <input
                type="radio"
                name="density"
                checked={preferences.density === d.value}
                onChange={() => track(updateAppearance({ density: d.value }))}
              />
              <span className="text-sm text-gray-900">{d.label}</span>
              <span className="text-xs text-gray-500">{d.description}</span>
            </label>
          ))}
        </div>
      </section>

      <section className="rounded-lg border border-gray-200 bg-white p-3">
        <label className="flex cursor-pointer items-center gap-2 px-2">
          <input
            type="checkbox"
            checked={preferences.sidebarCollapsed}
            onChange={(e) => track(updateAppearance({ sidebarCollapsed: e.target.checked }))}
          />
          <span className="text-sm text-gray-900">Start with the side menu closed</span>
        </label>
      </section>
    </div>
  );
}
