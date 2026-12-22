'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { KeyRound, Save } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { ItAdminService, LicenceDto } from '@/services/it-admin.service';
import { STATE_TEXT, seatText } from '@/components/it-admin/licence';

function message(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

export default function LicencePage() {
  const { user } = useAuth();
  const [licence, setLicence] = useState<LicenceDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLicence(await ItAdminService.getLicence());
      setError(null);
    } catch (e) {
      setError(message(e, 'Could not load the subscription'));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const state = licence ? STATE_TEXT[licence.state] : null;

  return (
    <div className="p-6 max-w-[1200px] space-y-4">
      <div className="flex items-center gap-3">
        <div className="p-2 bg-purple-100 rounded-lg">
          <KeyRound className="w-6 h-6 text-purple-700" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Licence</h1>
          <p className="text-sm text-gray-600">What this company&apos;s subscription includes and how much of it is used.</p>
        </div>
      </div>

      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>}

      {licence && state && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="bg-white rounded-xl border border-gray-200 p-4">
              <div className="text-xs text-gray-500">Plan</div>
              <div className="text-xl font-semibold text-gray-900">{licence.plan ?? 'Not set'}</div>
              <span className={`inline-block mt-2 px-2 py-0.5 rounded border text-xs ${state.cls}`}>{state.label}</span>
              <p className="text-xs text-gray-500 mt-2">{state.help}</p>
            </div>
            <div className="bg-white rounded-xl border border-gray-200 p-4">
              <div className="text-xs text-gray-500">User seats</div>
              <div className="text-xl font-semibold text-gray-900">{seatText(licence.seatsUsed, licence.seatLimit)}</div>
              {licence.seatLimit != null && (
                <div className="mt-2 h-2 bg-gray-100 rounded">
                  <div
                    className={`h-2 rounded ${licence.seatsUsed >= licence.seatLimit ? 'bg-red-500' : 'bg-blue-600'}`}
                    style={{ width: `${Math.min(100, (licence.seatsUsed / licence.seatLimit) * 100)}%` }}
                  />
                </div>
              )}
              <Link href="/it-admin/license/users" className="text-xs text-blue-600 hover:underline mt-2 inline-block">
                Who holds a seat
              </Link>
            </div>
            <div className="bg-white rounded-xl border border-gray-200 p-4">
              <div className="text-xs text-gray-500">Period</div>
              <div className="text-xl font-semibold text-gray-900">
                {licence.validUntil ? `Until ${new Date(`${licence.validUntil}T00:00:00`).toLocaleDateString()}` : 'No end date'}
              </div>
              <p className="text-xs text-gray-500 mt-2">
                {licence.validUntil ? `${licence.graceDays} days of grace after the end date, then read-only.` : ''}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-4">
            <div className="flex justify-between items-center mb-2">
              <h2 className="text-sm font-semibold text-gray-700">Modules</h2>
              <Link href="/it-admin/license/features" className="text-xs text-blue-600 hover:underline">
                Details
              </Link>
            </div>
            <div className="flex flex-wrap gap-2">
              {(licence.modules ?? []).map((m) => (
                <span
                  key={m.code}
                  className={`px-2 py-1 rounded border text-xs ${
                    m.included ? 'bg-green-50 text-green-700 border-green-200' : 'bg-gray-50 text-gray-400 border-gray-200 line-through'
                  }`}
                >
                  {m.name}
                </span>
              ))}
            </div>
          </div>

          {user?.isSystemAdmin && <SubscriptionForm licence={licence} onSaved={setLicence} />}
        </>
      )}
    </div>
  );
}

function SubscriptionForm({ licence, onSaved }: { licence: LicenceDto; onSaved: (l: LicenceDto) => void }) {
  const [plan, setPlan] = useState(licence.plan ?? '');
  const [seats, setSeats] = useState(licence.seatLimit?.toString() ?? '');
  const [validUntil, setValidUntil] = useState(licence.validUntil ?? '');
  const [graceDays, setGraceDays] = useState(String(licence.graceDays));
  const [allModules, setAllModules] = useState(licence.allModules);
  const [modules, setModules] = useState<string[]>((licence.modules ?? []).filter((m) => m.included).map((m) => m.code));
  const [notes, setNotes] = useState(licence.notes ?? '');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const save = async () => {
    setBusy(true);
    setResult(null);
    try {
      const saved = await ItAdminService.updateLicence({
        plan: plan.trim() || null,
        seatLimit: seats.trim() ? Number(seats) : null,
        validUntil: validUntil || null,
        graceDays: Number(graceDays) || 0,
        modules: allModules ? null : modules,
        notes: notes.trim() || null,
      });
      onSaved(saved);
      setResult({ ok: true, text: 'Subscription saved. Other servers apply it within a minute.' });
    } catch (e) {
      setResult({ ok: false, text: message(e, 'Could not save') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-purple-200 p-4 space-y-3">
      <div>
        <h2 className="text-sm font-semibold text-gray-800">Set subscription (system administrators)</h2>
        <p className="text-xs text-gray-500">
          Applies to the company chosen in the header. Empty seats = unlimited; empty end date = no end.
          {licence.updatedBy ? ` Last changed by ${licence.updatedBy}.` : ''}
        </p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-sm">
        <label className="block">
          <span className="text-xs text-gray-500">Plan name</span>
          <input value={plan} onChange={(e) => setPlan(e.target.value)} className="w-full mt-1 px-2 py-1.5 border border-gray-300 rounded-lg" />
        </label>
        <label className="block">
          <span className="text-xs text-gray-500">User seats</span>
          <input type="number" min={1} value={seats} onChange={(e) => setSeats(e.target.value)} className="w-full mt-1 px-2 py-1.5 border border-gray-300 rounded-lg" />
        </label>
        <label className="block">
          <span className="text-xs text-gray-500">Valid until</span>
          <input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} className="w-full mt-1 px-2 py-1.5 border border-gray-300 rounded-lg" />
        </label>
        <label className="block">
          <span className="text-xs text-gray-500">Grace days</span>
          <input type="number" min={0} max={90} value={graceDays} onChange={(e) => setGraceDays(e.target.value)} className="w-full mt-1 px-2 py-1.5 border border-gray-300 rounded-lg" />
        </label>
      </div>
      <div className="text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={allModules} onChange={(e) => setAllModules(e.target.checked)} />
          All modules
        </label>
        {!allModules && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-1 mt-2">
            {(licence.modules ?? []).map((m) => (
              <label key={m.code} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={modules.includes(m.code)}
                  onChange={(e) => setModules((cur) => (e.target.checked ? [...cur, m.code] : cur.filter((c) => c !== m.code)))}
                />
                {m.name}
              </label>
            ))}
          </div>
        )}
      </div>
      <label className="block text-sm">
        <span className="text-xs text-gray-500">Notes (contract, order number...)</span>
        <input value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full mt-1 px-2 py-1.5 border border-gray-300 rounded-lg" />
      </label>
      <div className="flex items-center gap-3">
        <button onClick={save} disabled={busy} className="flex items-center gap-1 px-3 py-1.5 bg-purple-600 text-white rounded-lg text-sm disabled:opacity-50">
          <Save className="w-4 h-4" /> Save subscription
        </button>
        {result && <span className={`text-sm ${result.ok ? 'text-green-700' : 'text-red-700'}`}>{result.text}</span>}
      </div>
    </div>
  );
}
