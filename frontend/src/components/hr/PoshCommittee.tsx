'use client';

import { useState } from 'react';
import { AlertTriangle, CheckCircle, Plus, Shield, Trash2 } from 'lucide-react';
import { poshCommitteeIssues, poshCommitteeService, type PoshCommitteeMember } from '@/services/hr-posh-committee.service';
import { useLoader } from '@/components/ui/LiveTabShell';

const ROLES = ['Presiding Officer', 'Member', 'External Member'];
const blank = { name: '', designation: '', role: 'Member', gender: 'Female', termFrom: '', termTo: '' };

/** The company's POSH Internal Committee: roster, statutory composition check, add / remove. */
export default function PoshCommittee({ onChange }: { onChange?: (count: number, compliant: boolean) => void }) {
  const { data, loading, error, retry } = useLoader<PoshCommitteeMember[]>(async () => {
    const rows = await poshCommitteeService.list();
    onChange?.(rows.length, poshCommitteeIssues(rows).length === 0);
    return rows;
  });
  const [form, setForm] = useState<typeof blank | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const members = data ?? [];
  const issues = poshCommitteeIssues(members);

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setActionError(null);
    try {
      await fn();
      retry();
    } catch (e: any) {
      setActionError(e?.response?.data?.message ?? e?.message ?? 'Action failed');
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    form &&
    act(async () => {
      await poshCommitteeService.create({
        name: (form.name ?? '').trim(),
        designation: form.designation || null,
        role: form.role,
        gender: form.gender,
        termFrom: form.termFrom || null,
        termTo: form.termTo || null,
      });
      setForm(null);
    });

  const input = 'w-full rounded border border-gray-300 px-2 py-1.5 text-sm';
  return (
    <div className="mb-3 rounded-lg border border-purple-200 bg-gradient-to-br from-purple-50 to-purple-100 p-3 shadow-sm">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Shield className="h-6 w-6 text-purple-600" />
          <h2 className="text-lg font-bold text-purple-900">Internal Committee (IC)</h2>
        </div>
        {!form && (
          <button onClick={() => setForm({ ...blank })} className="flex items-center gap-1 rounded-lg bg-purple-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-purple-700">
            <Plus className="h-4 w-4" /> Add member
          </button>
        )}
      </div>
      {loading ? (
        <p className="text-sm text-purple-700">Loading committee…</p>
      ) : error ? (
        <p className="text-sm text-red-700">{error} <button onClick={retry} className="underline">Retry</button></p>
      ) : (
        <>
          {issues.length === 0 ? (
            <p className="mb-2 flex items-center gap-1 text-sm text-green-700"><CheckCircle className="h-4 w-4" /> Composition meets section 4 of the POSH Act 2013.</p>
          ) : (
            <ul className="mb-2 space-y-0.5 text-sm text-amber-800">
              {issues.map((i) => <li key={i} className="flex items-center gap-1"><AlertTriangle className="h-4 w-4" /> {i}</li>)}
            </ul>
          )}
          {actionError && <p className="mb-2 text-sm text-red-700">{actionError}</p>}
          {form && (
            <div className="mb-3 grid grid-cols-1 gap-2 rounded-lg bg-white p-3 md:grid-cols-3">
              <input className={input} placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <input className={input} placeholder="Designation / organisation" value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} />
              <select className={input} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                {ROLES.map((r) => <option key={r}>{r}</option>)}
              </select>
              <select className={input} value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
                <option>Female</option><option>Male</option><option>Other</option>
              </select>
              <label className="text-xs text-gray-600">Term from<input type="date" className={input} value={form.termFrom} onChange={(e) => setForm({ ...form, termFrom: e.target.value })} /></label>
              <label className="text-xs text-gray-600">Term to<input type="date" className={input} value={form.termTo} onChange={(e) => setForm({ ...form, termTo: e.target.value })} /></label>
              <div className="flex gap-2 md:col-span-3">
                <button onClick={save} disabled={busy || !form.name.trim()} className="rounded-lg bg-purple-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-purple-700 disabled:opacity-50">Save</button>
                <button onClick={() => setForm(null)} className="rounded-lg px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100">Cancel</button>
              </div>
            </div>
          )}
          {members.length === 0 ? (
            <p className="text-sm text-purple-700">No committee members recorded yet.</p>
          ) : (
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {members.map((member) => (
                <div key={member.id} className="rounded-lg border border-purple-200 bg-white p-3">
                  <div className="mb-2 flex items-start justify-between">
                    <div>
                      <p className="text-sm font-bold text-gray-900">{member.name}</p>
                      <p className="text-xs text-gray-600">{member.designation ?? ''}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {member.gender && (
                        <span className={`rounded px-2 py-1 text-xs font-medium ${member.gender === 'Female' ? 'bg-pink-100 text-pink-700' : 'bg-blue-100 text-blue-700'}`}>{member.gender}</span>
                      )}
                      <button onClick={() => act(() => poshCommitteeService.remove(member.id))} disabled={busy} className="text-gray-400 hover:text-red-600" aria-label={`Remove ${member.name}`}>
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="rounded bg-purple-100 px-2 py-1 text-xs font-medium text-purple-700">{member.role}</span>
                    <p className="text-xs text-gray-600">Term: {member.termFrom ?? '—'} to {member.termTo ?? '—'}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
