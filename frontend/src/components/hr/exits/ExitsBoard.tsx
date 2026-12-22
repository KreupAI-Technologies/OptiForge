'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, LogOut, Plus, RefreshCw, Search } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import {
  Exit,
  ExitDepartment,
  ExitStage,
  ExitSummary,
  RESIGNATION_REASONS,
  STAGE_LABEL,
  exitsService as api,
} from '@/services/hr-exits.service';
import { day, errText, input, money } from '../recruitment/ui';
import { StageBadge } from './StageBadge';
import ExitDetail, { ExitFocus } from './ExitDetail';
import { ResignationDialog } from './ExitDialogs';

const ALL_STAGES: ExitStage[] = ['submitted', 'early_release_requested', 'clearance', 'settlement', 'ready_to_exit', 'exited', 'rejected', 'withdrawn'];

/**
 * HR > Offboarding pages: real exits with the step each can take next. Each
 * page shows the exits at its step and opens the matching section.
 */
export default function ExitsBoard({
  title,
  subtitle,
  stages,
  focus = 'resignation',
  department,
  showSummary,
  allowNew,
}: {
  title: string;
  subtitle?: string;
  /** Stages listed by default; the filter lets the user widen it. */
  stages?: ExitStage[];
  focus?: ExitFocus;
  department?: ExitDepartment;
  showSummary?: boolean;
  allowNew?: boolean;
}) {
  const [rows, setRows] = useState<Exit[]>([]);
  const [summary, setSummary] = useState<ExitSummary | null>(null);
  const [stageFilter, setStageFilter] = useState<string>(stages?.length === 1 ? stages[0] : '');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Exit | null>(null);
  const [adding, setAdding] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [list, s] = await Promise.all([api.list(), showSummary ? api.summary() : Promise.resolve(null)]);
      setRows(list);
      setSummary(s);
    } catch (e) {
      setError(errText(e));
    } finally {
      setLoading(false);
    }
  }, [showSummary]);

  useEffect(() => {
    load();
  }, [load]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (stageFilter ? r.stage === stageFilter : !stages || stages.includes(r.stage)) &&
        (!q || [r.employeeName, r.employeeCode, r.resignationNumber].some((v) => v?.toLowerCase().includes(q))),
    );
  }, [rows, stageFilter, stages, search]);

  // The list rows carry only the clearance header; the detail panel needs its
  // checklist items and asset returns, so open a row from the full record.
  const open = async (r: Exit) => {
    setSelected(r);
    setError(null);
    try {
      const full = await api.get(r.id);
      setSelected((cur) => (cur?.id === r.id ? full : cur));
    } catch (e) {
      setError(errText(e));
    }
  };

  const changed = (x?: Exit) => {
    if (x?.id) setSelected(x);
    load();
  };

  const extra = (r: Exit) => {
    if (focus === 'clearance' && r.clearance) {
      const keys = department ? [department.toLowerCase()] : ['it', 'hr', 'finance', 'admin', 'manager'];
      const done = keys.filter((k) => (r.clearance as any)[`${k}Clearance`]).length;
      return `${done}/${keys.length} signed off`;
    }
    if (focus === 'settlement') return r.settlement ? `${money(r.settlement.netPayable)} · ${(r.settlement.status ?? '').replace('_', ' ')}` : 'not calculated';
    if (focus === 'interview') return r.exitInterview ? `${r.exitInterview.status} ${day(r.exitInterview.scheduledDate)}` : 'not scheduled';
    if (focus === 'documents') return `${(r.exitDocuments ?? []).length} issued`;
    return RESIGNATION_REASONS[r.resignationReason] ?? r.resignationReason;
  };

  return (
    <div className="p-6 space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><LogOut className="h-6 w-6 text-blue-600" /> {title}</h1>
          {subtitle && <p className="text-sm text-gray-500">{subtitle}</p>}
        </div>
        <div className="flex gap-2">
          <button onClick={() => load()} className="px-3 py-2 rounded-lg border text-sm flex items-center gap-1"><RefreshCw className="h-4 w-4" /> Refresh</button>
          <button
            onClick={() =>
              exportToCsv('exits', shown.map((r) => ({
                Number: r.resignationNumber, Employee: r.employeeName, Code: r.employeeCode, Resigned: day(r.resignationDate),
                'Last day': day(r.lastWorkingDay), Reason: RESIGNATION_REASONS[r.resignationReason] ?? r.resignationReason,
                Stage: STAGE_LABEL[r.stage], 'Net settlement': r.settlement?.netPayable ?? '',
              })))
            }
            className="px-3 py-2 rounded-lg border text-sm flex items-center gap-1"
          >
            <Download className="h-4 w-4" /> Export
          </button>
          {allowNew && (
            <button onClick={() => setAdding(true)} className="px-3 py-2 rounded-lg bg-blue-600 text-white text-sm flex items-center gap-1">
              <Plus className="h-4 w-4" /> Record resignation
            </button>
          )}
        </div>
      </div>

      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-7 gap-3">
          {[
            ['Awaiting acceptance', summary.pendingAcceptance, 'submitted'],
            ['Early release requests', summary.earlyReleaseRequests, 'early_release_requested'],
            ['In clearance', summary.inClearance, 'clearance'],
            ['Settlement pending', summary.settlementPending, 'settlement'],
            ['Ready to exit', summary.readyToExit, 'ready_to_exit'],
            ['Leaving in 30 days', summary.leavingIn30Days, ''],
            ['Exited this year', summary.exitedThisYear, 'exited'],
          ].map(([l, v, st]) => (
            <button key={l as string} onClick={() => setStageFilter(st as string)} className="bg-white border rounded-lg p-3 text-left hover:border-blue-400">
              <p className="text-xs text-gray-500">{l}</p>
              <p className="text-2xl font-semibold text-gray-900">{v}</p>
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative">
          <Search className="h-4 w-4 absolute left-2 top-2.5 text-gray-400" />
          <input className={`${input} pl-8 w-64`} placeholder="Search employee or number" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className={`${input} w-56`} value={stageFilter} onChange={(e) => setStageFilter(e.target.value)}>
          <option value="">{stages ? 'This step' : 'All exits'}</option>
          {ALL_STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
        </select>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex gap-4 items-start">
        <div className="flex-1 bg-white border rounded-lg overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr>
                <th className="px-3 py-2">Employee</th>
                <th className="px-3 py-2">Resigned</th>
                <th className="px-3 py-2">Last day</th>
                <th className="px-3 py-2">{focus === 'resignation' ? 'Reason' : 'Progress'}</th>
                <th className="px-3 py-2">Stage</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {loading && !rows.length ? (
                <tr><td colSpan={5} className="px-3 py-6 text-center text-gray-500">Loading…</td></tr>
              ) : !shown.length ? (
                <tr><td colSpan={5} className="px-3 py-6 text-center text-gray-500">No exits at this step.</td></tr>
              ) : (
                shown.map((r) => (
                  <tr key={r.id} onClick={() => open(r)} className={`cursor-pointer hover:bg-blue-50 ${selected?.id === r.id ? 'bg-blue-50' : ''}`}>
                    <td className="px-3 py-2"><p className="font-medium text-gray-900">{r.employeeName}</p><p className="text-xs text-gray-500">{r.employeeCode} · {r.resignationNumber}</p></td>
                    <td className="px-3 py-2">{day(r.resignationDate)}</td>
                    <td className="px-3 py-2">{day(r.lastWorkingDay)}{['accepted', 'early_release_requested', 'submitted'].includes(r.status) && <p className="text-xs text-gray-500">{r.daysToLastDay >= 0 ? `in ${r.daysToLastDay} days` : `${-r.daysToLastDay} days ago`}</p>}</td>
                    <td className="px-3 py-2 text-xs">{extra(r)}</td>
                    <td className="px-3 py-2"><StageBadge stage={r.stage} /></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {selected && (
          <ExitDetail key={`${selected.id}-${focus}`} x={selected} focus={focus} department={department} onChange={changed} onClose={() => setSelected(null)} />
        )}
      </div>
      {adding && <ResignationDialog onClose={() => setAdding(false)} onSaved={changed} />}
    </div>
  );
}
