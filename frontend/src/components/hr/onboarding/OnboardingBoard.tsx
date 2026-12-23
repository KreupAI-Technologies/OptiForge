'use client';

import { DataGrid } from '@/components/data-grid';
import { Button, buttonVariants } from '@/components/ui/button';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Download, Plus, RefreshCw, Search } from 'lucide-react';
import apiClient from '@/lib/api-client';
import { exportToCsv } from '@/lib/export';
import {
  Onboarding,
  OnboardingStage,
  OnboardingSummary,
  STAGE_LABEL,
  STATUS_LABEL,
  STEP,
  StepKey,
  onboardingService as api,
} from '@/services/hr-onboarding.service';
import { Badge, Field, Shell, day, errText, input } from '../recruitment/ui';
import OnboardingDetail from './OnboardingDetail';

type EmployeeOption = { id: string; employeeCode: string; fullName?: string; firstName?: string; lastName?: string; joiningDate?: string; status?: string };

function StartDialog({ onClose, onSaved }: { onClose: () => void; onSaved: (p: Onboarding) => void }) {
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [employeeId, setEmployeeId] = useState('');
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    apiClient.get('/hr/employees').then((r) => setEmployees(Array.isArray(r.data) ? r.data : [])).catch(() => setEmployees([]));
  }, []);
  return (
    <Shell title="Start onboarding" subtitle="Hiring a candidate in Recruitment starts onboarding on its own; use this for joiners added another way."
      onClose={onClose} submitLabel="Start" busy={busy} error={error}
      onSubmit={async () => {
        if (!employeeId) return setError('Choose the employee');
        setBusy(true);
        setError(null);
        try {
          onSaved(await api.start({ employeeId, expectedJoiningDate: date || undefined }));
          onClose();
        } catch (e) {
          setError(errText(e));
        } finally {
          setBusy(false);
        }
      }}>
      <Field label="Employee">
        <select className={input} value={employeeId} onChange={(e) => {
          setEmployeeId(e.target.value);
          const emp = employees.find((x) => x.id === e.target.value);
          if (emp?.joiningDate && !date) setDate(String(emp.joiningDate).slice(0, 10));
        }}>
          <option value="">Choose…</option>
          {employees.filter((e) => !['Resigned', 'Terminated', 'Retired'].includes(e.status ?? '')).map((e) => (
            <option key={e.id} value={e.id}>{e.employeeCode} — {e.fullName ?? `${e.firstName} ${e.lastName}`}</option>
          ))}
        </select>
      </Field>
      <Field label="Expected joining date"><input type="date" className={input} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
    </Shell>
  );
}

/**
 * HR > Onboarding pages: real joiners with their staged checklist. Each page
 * lists the joiners at its stage and highlights its steps.
 */
export default function OnboardingBoard({
  title,
  subtitle,
  stages,
  focus,
  showSummary,
  allowNew,
}: {
  title: string;
  subtitle?: string;
  stages?: OnboardingStage[];
  focus?: StepKey[];
  showSummary?: boolean;
  allowNew?: boolean;
}) {
  const [rows, setRows] = useState<Onboarding[]>([]);
  const [summary, setSummary] = useState<OnboardingSummary | null>(null);
  const [selected, setSelected] = useState<Onboarding | null>(null);
  const [statusFilter, setStatusFilter] = useState('open');
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [list, s] = await Promise.all([api.list({ stage: stages }), showSummary ? api.summary() : Promise.resolve(null)]);
      setRows(list);
      setSummary(s);
    } catch (e) {
      setError(errText(e));
    } finally {
      setLoading(false);
    }
  }, [stages, showSummary]);
  useEffect(() => {
    load();
  }, [load]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (statusFilter === 'all' || (statusFilter === 'open' ? ['pending', 'in_progress', 'on_hold'].includes(r.status) : r.status === statusFilter)) &&
        (!q || [r.candidateName, r.onboardingNumber, r.candidateEmail].some((v) => v?.toLowerCase().includes(q))),
    );
  }, [rows, statusFilter, search]);

  const focusState = (r: Onboarding) => {
    if (!focus?.length) return STAGE_LABEL[r.currentStage] ?? r.currentStage;
    return focus
      .map((k) => {
        if (k === 'documents') {
          const m = (r.documents ?? []).filter((d) => d.isMandatory);
          return `${m.filter((d) => d.status === 'verified').length}/${m.length} documents verified`;
        }
        const it = (r.checklistItems ?? []).find((i) => (i.itemName ?? '').startsWith(STEP[k]));
        return `${STEP[k]}: ${it ? (it.status ?? '').replace('_', ' ') : '—'}`;
      })
      .join(' · ');
  };

  const changed = (p?: Onboarding) => {
    if (p?.id) setSelected(p);
    load();
  };

  return (
    <div className="p-3 space-y-3">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2"> {title}</h1>
          {subtitle && <p className="text-sm text-gray-500">{subtitle}</p>}
        </div>
        <div className="flex gap-2">
          <Link href="/hr/recruitment/offers" className={buttonVariants({ variant: 'outline' })}>Offers</Link>
          <Button variant="outline" onClick={() => load()}><RefreshCw /> Refresh</Button>
          <Button
            variant="outline"
            onClick={() => exportToCsv('onboarding', shown.map((r) => ({
              Number: r.onboardingNumber, Joiner: r.candidateName, Email: r.candidateEmail, 'Expected joining': day(r.expectedJoiningDate),
              Joined: day(r.actualJoiningDate), Stage: STAGE_LABEL[r.currentStage], Status: STATUS_LABEL[r.status], 'Done %': r.completionPercentage,
            })))}
          >
            <Download /> Export
          </Button>
          {allowNew && (
            <Button onClick={() => setAdding(true)}><Plus /> Start onboarding</Button>
          )}
        </div>
      </div>

      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-7 gap-2">
          {[
            ['In progress', summary.inProgress],
            ['Pre-joining', summary.preJoining],
            ['Joining', summary.joining],
            ['Orientation', summary.orientation],
            ['On hold', summary.onHold],
            ['Joining in 14 days', summary.joiningNext14Days],
            ['Completed this month', summary.completedThisMonth],
          ].map(([l, v]) => (
            <div key={l as string} className="bg-white border rounded-lg p-3">
              <p className="text-xs text-gray-500">{l}</p>
              <p className="text-xl font-semibold text-gray-900">{v}</p>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative">
          <Search className="h-4 w-4 absolute left-2 top-2.5 text-gray-400" />
          <input className={`${input} pl-8 w-64`} placeholder="Search joiner" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className={`${input} w-48`} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="open">Open</option>
          <option value="on_hold">On hold</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
          <option value="all">All</option>
        </select>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex gap-3 items-start">
        <div className="flex-1 bg-white border rounded-lg overflow-x-auto">
          <DataGrid search={false}>
            <thead className="text-gray-500">
              <tr>
                <th>Joiner</th>
                <th>Joining</th>
                <th>{focus?.length ? 'This step' : 'Stage'}</th>
                <th>Progress</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {loading && !rows.length ? (
                <tr><td colSpan={5} className="text-center text-gray-500">Loading…</td></tr>
              ) : !shown.length ? (
                <tr><td colSpan={5} className="text-center text-gray-500">No joiners here. Hiring a candidate starts onboarding.</td></tr>
              ) : (
                shown.map((r) => (
                  <tr key={r.id} onClick={() => setSelected(r)} className={`cursor-pointer hover:bg-blue-50 ${selected?.id === r.id ? 'bg-blue-50' : ''}`}>
                    <td><p className="font-medium text-gray-900">{r.candidateName}</p><p className="text-xs text-gray-500">{r.onboardingNumber}</p></td>
                    <td>{day(r.actualJoiningDate ?? r.expectedJoiningDate)}<p className="text-xs text-gray-500">{r.actualJoiningDate ? 'joined' : 'expected'}</p></td>
                    <td>{focusState(r)}</td>
                    <td className="w-32"><div className="h-2 bg-gray-100 rounded"><div className="h-2 bg-blue-600 rounded" style={{ width: `${r.completionPercentage}%` }} /></div><p className="text-xs text-gray-500">{r.completionPercentage}%</p></td>
                    <td><Badge value={STATUS_LABEL[r.status] ?? r.status} /></td>
                  </tr>
                ))
              )}
            </tbody>
          </DataGrid>
        </div>
        {selected && <OnboardingDetail key={selected.id} p={selected} focus={focus} onChange={changed} onClose={() => setSelected(null)} />}
      </div>
      {adding && <StartDialog onClose={() => setAdding(false)} onSaved={changed} />}
    </div>
  );
}
