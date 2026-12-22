'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle, Download, Plus, RefreshCw, Search, X } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { Shell } from '@/components/sales/DialogShell';
import {
  apiError,
  Incident,
  INCIDENT_SEVERITIES,
  INCIDENT_STATUS_LABEL,
  INCIDENT_TYPES,
  IncidentStatus,
  NewIncident,
  SafetyIncidentsService,
} from '@/services/safety-incidents.service';

const TONE: Record<IncidentStatus, string> = {
  reported: 'bg-amber-100 text-amber-800',
  investigating: 'bg-blue-100 text-blue-800',
  'action-pending': 'bg-purple-100 text-purple-800',
  closed: 'bg-green-100 text-green-800',
};
const SEVERITY_TONE: Record<string, string> = {
  minor: 'bg-gray-100 text-gray-700',
  moderate: 'bg-yellow-100 text-yellow-800',
  serious: 'bg-orange-100 text-orange-800',
  critical: 'bg-red-100 text-red-800',
};
const label = (s: string) => s.replace(/-/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

type Dialog =
  | { kind: 'report' }
  | { kind: 'investigate'; incident: Incident }
  | { kind: 'findings'; incident: Incident };

/**
 * Safety incidents with the next step each can take. `statuses` narrows the
 * list (e.g. investigation queue), `type` to one kind (near misses), and
 * `reportFirst` opens with the report form.
 */
export default function IncidentsBoard({
  title,
  subtitle,
  statuses,
  type,
  reportFirst,
}: {
  title: string;
  subtitle: string;
  statuses?: IncidentStatus[];
  type?: string;
  reportFirst?: boolean;
}) {
  const [rows, setRows] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | IncidentStatus>('all');
  const [dialog, setDialog] = useState<Dialog | null>(reportFirst ? { kind: 'report' } : null);
  const [open, setOpen] = useState<Incident | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await SafetyIncidentsService.list({ status: statuses?.join(','), type }));
    } catch (e) {
      setError(apiError(e, 'Could not load incidents'));
    } finally {
      setLoading(false);
    }
    // statuses is a constant per page
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type]);

  useEffect(() => {
    load();
  }, [load]);

  const upsert = (i: Incident, message: string) => {
    setRows((l) => {
      const next = l.some((x) => x.id === i.id) ? l.map((x) => (x.id === i.id ? i : x)) : [i, ...l];
      return next.filter((x) => (!statuses || statuses.includes(x.status)) && (!type || x.type === type));
    });
    if (open?.id === i.id) setOpen(i);
    setDialog(null);
    setNotice(message);
  };

  const run = async (i: Incident, fn: () => Promise<Incident>, message: string) => {
    setBusy(i.id);
    setError(null);
    try {
      upsert(await fn(), message);
    } catch (e) {
      setError(apiError(e, 'The action failed'));
    } finally {
      setBusy(null);
    }
  };

  const remove = async (i: Incident) => {
    if (!window.confirm(`Delete ${i.incidentNumber}?`)) return;
    try {
      await SafetyIncidentsService.remove(i.id);
      setRows((l) => l.filter((x) => x.id !== i.id));
      setNotice(`${i.incidentNumber} deleted`);
    } catch (e) {
      setError(apiError(e, 'Could not delete'));
    }
  };

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (status === 'all' || r.status === status) &&
        (!q || `${r.incidentNumber} ${r.location} ${r.description} ${r.department ?? ''} ${r.employeeInvolved ?? ''}`.toLowerCase().includes(q)),
    );
  }, [rows, search, status]);

  const stats = useMemo(() => {
    const openActions = rows.reduce((t, r) => t + (r.correctiveActions ?? []).filter((a) => !a.done).length, 0);
    const overdue = rows.reduce(
      (t, r) => t + (r.correctiveActions ?? []).filter((a) => !a.done && a.dueDate < new Date().toISOString().slice(0, 10)).length,
      0,
    );
    return {
      total: rows.length,
      open: rows.filter((r) => r.status !== 'closed').length,
      lostDays: rows.reduce((t, r) => t + (Number(r.daysLost) || 0), 0),
      openActions,
      overdue,
    };
  }, [rows]);

  const handleExport = () =>
    exportToCsv(
      'safety-incidents',
      shown.map((r) => ({
        number: r.incidentNumber,
        date: r.incidentDate,
        type: r.type,
        severity: r.severity,
        location: r.location,
        department: r.department ?? '',
        description: r.description,
        status: r.status,
        investigator: r.investigator ?? '',
        rootCause: r.rootCause ?? '',
        daysLost: r.daysLost ?? 0,
        openActions: (r.correctiveActions ?? []).filter((a) => !a.done).length,
      })),
    );

  const available: IncidentStatus[] = statuses ?? ['reported', 'investigating', 'action-pending', 'closed'];
  const btn = 'px-2 py-1 text-xs rounded border disabled:opacity-50';

  return (
    <div className="w-full h-full px-3 py-2 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <AlertTriangle className="h-6 w-6 text-orange-600" /> {title}
          </h1>
          <p className="text-sm text-gray-600">{subtitle}</p>
        </div>
        <div className="flex gap-2">
          <button onClick={load} className="px-3 py-2 text-sm border rounded-lg flex items-center gap-1">
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
          <button onClick={handleExport} className="px-3 py-2 text-sm border rounded-lg flex items-center gap-1">
            <Download className="h-4 w-4" /> Export
          </button>
          <button onClick={() => setDialog({ kind: 'report' })} className="px-3 py-2 text-sm rounded-lg bg-red-600 text-white flex items-center gap-1">
            <Plus className="h-4 w-4" /> {type === 'near-miss' ? 'Report near miss' : 'Report incident'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
        <Stat label="Incidents" value={stats.total} />
        <Stat label="Open" value={stats.open} />
        <Stat label="Lost days" value={stats.lostDays} />
        <Stat label="Open actions" value={stats.openActions} />
        <Stat label="Overdue actions" value={stats.overdue} warn={stats.overdue > 0} />
      </div>

      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative">
          <Search className="h-4 w-4 absolute left-2 top-2.5 text-gray-400" />
          <input
            className="pl-8 pr-3 py-2 border rounded-lg text-sm w-72"
            placeholder="Search number, location, description"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {(['all', ...available] as const).map((s) => (
          <button
            key={s}
            onClick={() => setStatus(s)}
            className={`px-3 py-1.5 text-sm rounded-full border ${status === s ? 'bg-gray-900 text-white border-gray-900' : 'bg-white'}`}
          >
            {s === 'all' ? 'All' : INCIDENT_STATUS_LABEL[s]}
          </button>
        ))}
      </div>

      {error && <div className="p-2 text-sm rounded bg-red-50 text-red-700 border border-red-200">{error}</div>}
      {notice && <div className="p-2 text-sm rounded bg-green-50 text-green-700 border border-green-200">{notice}</div>}

      <div className="bg-white border rounded-lg overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-gray-600">
            <tr>
              <th className="px-3 py-2">Incident</th>
              <th className="px-3 py-2">When / where</th>
              <th className="px-3 py-2">Type</th>
              <th className="px-3 py-2">Severity</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-gray-500">Loading…</td>
              </tr>
            )}
            {!loading && shown.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-gray-500">No incidents here.</td>
              </tr>
            )}
            {shown.map((r) => {
              const openActions = (r.correctiveActions ?? []).filter((a) => !a.done).length;
              const b = busy === r.id;
              return (
                <tr key={r.id} className="border-t align-top">
                  <td className="px-3 py-2 max-w-md">
                    <div className="font-medium">{r.incidentNumber}</div>
                    <div className="text-xs text-gray-600 line-clamp-2">{r.description}</div>
                  </td>
                  <td className="px-3 py-2">
                    {r.incidentDate} {r.incidentTime ?? ''}
                    <div className="text-xs text-gray-500">
                      {r.location}
                      {r.department ? ` · ${r.department}` : ''}
                    </div>
                  </td>
                  <td className="px-3 py-2">{label(r.type)}</td>
                  <td className="px-3 py-2">
                    <span className={`px-2 py-0.5 rounded-full text-xs ${SEVERITY_TONE[r.severity] ?? 'bg-gray-100'}`}>{label(r.severity)}</span>
                  </td>
                  <td className="px-3 py-2">
                    <span className={`px-2 py-0.5 rounded-full text-xs ${TONE[r.status] ?? 'bg-gray-100'}`}>
                      {INCIDENT_STATUS_LABEL[r.status] ?? r.status}
                    </span>
                    {r.investigator && <div className="text-xs text-gray-500 mt-1">Investigator: {r.investigator}</div>}
                    {openActions > 0 && <div className="text-xs text-purple-700">{openActions} action(s) open</div>}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      <button className={btn} onClick={() => setOpen(r)}>
                        Details
                      </button>
                      {r.status === 'reported' && (
                        <>
                          <button className={`${btn} bg-blue-600 text-white border-blue-600`} disabled={b} onClick={() => setDialog({ kind: 'investigate', incident: r })}>
                            Start investigation
                          </button>
                          <button className={btn} disabled={b} onClick={() => remove(r)}>
                            Delete
                          </button>
                        </>
                      )}
                      {(r.status === 'investigating' || r.status === 'action-pending') && (
                        <button className={`${btn} bg-purple-600 text-white border-purple-600`} disabled={b} onClick={() => setDialog({ kind: 'findings', incident: r })}>
                          {r.status === 'investigating' ? 'Record root cause & actions' : 'Add actions'}
                        </button>
                      )}
                      {r.status === 'action-pending' && openActions === 0 && (
                        <button
                          className={`${btn} bg-green-600 text-white border-green-600`}
                          disabled={b}
                          onClick={() => run(r, () => SafetyIncidentsService.close(r.id), `${r.incidentNumber} closed`)}
                        >
                          Close
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {open && (
        <div className="fixed inset-0 bg-black/40 z-40 flex justify-end" role="dialog" aria-modal="true">
          <div className="bg-white w-full max-w-2xl h-full flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 border-b">
              <div>
                <h2 className="font-semibold">{open.incidentNumber}</h2>
                <p className="text-sm text-gray-500">
                  {label(open.type)} · {label(open.severity)} · {INCIDENT_STATUS_LABEL[open.status] ?? open.status}
                </p>
              </div>
              <button aria-label="Close" className="p-1 rounded hover:bg-gray-100" onClick={() => setOpen(null)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-4 space-y-3 overflow-y-auto text-sm">
              <Field k="Occurred" v={`${open.incidentDate} ${open.incidentTime ?? ''} at ${open.location}${open.department ? `, ${open.department}` : ''}`} />
              <Field k="Description" v={open.description} />
              <Field k="Immediate action" v={open.immediateAction} />
              <Field k="Person involved" v={open.employeeInvolved} />
              <Field k="Reported" v={`${open.reportedDate} by ${open.reportedBy ?? '—'}`} />
              <Field k="Medical attention / lost days" v={`${open.medicalAttention ? 'Yes' : 'No'} / ${open.daysLost ?? 0}`} />
              <Field k="Investigator" v={open.investigator} />
              <Field k="Root cause" v={open.rootCause} />
              {open.closedAt && <Field k="Closed" v={`${String(open.closedAt).slice(0, 10)} by ${open.closedBy}`} />}
              <div>
                <div className="font-medium mb-1">Corrective and preventive actions</div>
                {(open.correctiveActions ?? []).length === 0 && <p className="text-gray-500">None recorded yet.</p>}
                <ul className="space-y-2">
                  {(open.correctiveActions ?? []).map((a, idx) => (
                    <li key={idx} className="border rounded p-2 flex justify-between gap-2">
                      <div>
                        <div className={a.done ? 'line-through text-gray-500' : ''}>{a.action}</div>
                        <div className="text-xs text-gray-500">
                          {label(a.kind)} · {a.owner} · due {a.dueDate}
                          {a.done ? ` · done ${String(a.doneAt).slice(0, 10)} by ${a.doneBy}${a.note ? `: ${a.note}` : ''}` : ''}
                        </div>
                      </div>
                      {!a.done && open.status === 'action-pending' && (
                        <button
                          className="px-2 py-1 text-xs rounded bg-green-600 text-white h-fit flex items-center gap-1"
                          onClick={() => {
                            const note = window.prompt('Completion note (optional)') ?? undefined;
                            run(open, () => SafetyIncidentsService.completeAction(open.id, idx, note), 'Action marked done');
                          }}
                        >
                          <CheckCircle className="h-3 w-3" /> Done
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      {dialog?.kind === 'report' && (
        <ReportDialog defaultType={type ?? 'injury'} onClose={() => setDialog(null)} onDone={(i) => upsert(i, `${i.incidentNumber} reported`)} />
      )}
      {dialog?.kind === 'investigate' && (
        <InvestigateDialog incident={dialog.incident} onClose={() => setDialog(null)} onDone={(i) => upsert(i, `${i.incidentNumber} under investigation`)} />
      )}
      {dialog?.kind === 'findings' && (
        <FindingsDialog incident={dialog.incident} onClose={() => setDialog(null)} onDone={(i) => upsert(i, `Findings recorded on ${i.incidentNumber}`)} />
      )}
    </div>
  );
}

function Stat({ label: l, value, warn }: { label: string; value: number; warn?: boolean }) {
  return (
    <div className="bg-white border rounded-lg p-3">
      <div className="text-xs text-gray-500">{l}</div>
      <div className={`text-xl font-semibold ${warn ? 'text-red-600' : ''}`}>{value}</div>
    </div>
  );
}

function Field({ k, v }: { k: string; v?: string | null }) {
  return (
    <div>
      <div className="text-xs text-gray-500">{k}</div>
      <div className="whitespace-pre-wrap">{v || '—'}</div>
    </div>
  );
}

const input = 'mt-1 w-full border rounded px-2 py-1.5';

function ReportDialog({ defaultType, onClose, onDone }: { defaultType: string; onClose: () => void; onDone: (i: Incident) => void }) {
  const [f, setF] = useState<NewIncident>({
    incidentDate: new Date().toISOString().slice(0, 10),
    incidentTime: '',
    location: '',
    department: '',
    severity: 'minor',
    type: defaultType,
    description: '',
    employeeInvolved: '',
    witnessCount: 0,
    medicalAttention: false,
    daysLost: 0,
    immediateAction: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof NewIncident, v: unknown) => setF((x) => ({ ...x, [k]: v }));
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const body: NewIncident = { ...f };
      (Object.keys(body) as (keyof NewIncident)[]).forEach((k) => body[k] === '' && delete body[k]);
      onDone(await SafetyIncidentsService.report(body));
    } catch (e) {
      setError(apiError(e, 'Could not report the incident'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell title="Report a safety incident" subtitle="Reported in your name; the safety team assigns an investigator" onClose={onClose} onSubmit={submit} submitLabel="Report" busy={busy} error={error} wide>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">
          Date
          <input type="date" required className={input} value={f.incidentDate} onChange={(e) => set('incidentDate', e.target.value)} />
        </label>
        <label className="text-sm">
          Time
          <input type="time" className={input} value={f.incidentTime} onChange={(e) => set('incidentTime', e.target.value)} />
        </label>
        <label className="text-sm">
          Type
          <select className={input} value={f.type} onChange={(e) => set('type', e.target.value)}>
            {INCIDENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {label(t)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Severity
          <select className={input} value={f.severity} onChange={(e) => set('severity', e.target.value)}>
            {INCIDENT_SEVERITIES.map((t) => (
              <option key={t} value={t}>
                {label(t)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Location
          <input required className={input} value={f.location} onChange={(e) => set('location', e.target.value)} />
        </label>
        <label className="text-sm">
          Department
          <input className={input} value={f.department} onChange={(e) => set('department', e.target.value)} />
        </label>
        <label className="text-sm col-span-2">
          What happened
          <textarea required rows={3} className={input} value={f.description} onChange={(e) => set('description', e.target.value)} />
        </label>
        <label className="text-sm col-span-2">
          Immediate action taken
          <textarea rows={2} className={input} value={f.immediateAction} onChange={(e) => set('immediateAction', e.target.value)} />
        </label>
        <label className="text-sm">
          Person involved
          <input className={input} value={f.employeeInvolved} onChange={(e) => set('employeeInvolved', e.target.value)} />
        </label>
        <label className="text-sm">
          Witnesses
          <input type="number" min={0} className={input} value={f.witnessCount} onChange={(e) => set('witnessCount', Number(e.target.value))} />
        </label>
        <label className="text-sm flex items-center gap-2 mt-5">
          <input type="checkbox" checked={!!f.medicalAttention} onChange={(e) => set('medicalAttention', e.target.checked)} /> Medical attention needed
        </label>
        <label className="text-sm">
          Days lost
          <input type="number" min={0} className={input} value={f.daysLost} onChange={(e) => set('daysLost', Number(e.target.value))} />
        </label>
      </div>
    </Shell>
  );
}

function InvestigateDialog({ incident, onClose, onDone }: { incident: Incident; onClose: () => void; onDone: (i: Incident) => void }) {
  const [investigator, setInvestigator] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      onDone(await SafetyIncidentsService.investigate(incident.id, investigator));
    } catch (e) {
      setError(apiError(e, 'Could not start the investigation'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell title={`Investigate ${incident.incidentNumber}`} subtitle={incident.description} onClose={onClose} onSubmit={submit} submitLabel="Start investigation" busy={busy} error={error}>
      <label className="text-sm block">
        Investigator
        <input required className={input} value={investigator} onChange={(e) => setInvestigator(e.target.value)} />
      </label>
    </Shell>
  );
}

function FindingsDialog({ incident, onClose, onDone }: { incident: Incident; onClose: () => void; onDone: (i: Incident) => void }) {
  const [rootCause, setRootCause] = useState(incident.rootCause ?? '');
  const [daysLost, setDaysLost] = useState<number>(Number(incident.daysLost) || 0);
  const due = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
  const [actions, setActions] = useState([{ action: '', owner: '', dueDate: due, kind: 'corrective' }]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const setAction = (i: number, k: string, v: string) => setActions((l) => l.map((a, j) => (j === i ? { ...a, [k]: v } : a)));
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      onDone(await SafetyIncidentsService.findings(incident.id, { rootCause, daysLost, actions: actions.filter((a) => (a.action ?? '').trim()) }));
    } catch (e) {
      setError(apiError(e, 'Could not record the findings'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell title={`Findings for ${incident.incidentNumber}`} subtitle="Root cause and the corrective / preventive actions to close it" onClose={onClose} onSubmit={submit} submitLabel="Save findings" busy={busy} error={error} wide>
      <label className="text-sm block">
        Root cause
        <textarea required rows={3} className={input} value={rootCause} onChange={(e) => setRootCause(e.target.value)} />
      </label>
      <label className="text-sm block w-40">
        Days lost
        <input type="number" min={0} className={input} value={daysLost} onChange={(e) => setDaysLost(Number(e.target.value))} />
      </label>
      <div className="space-y-2">
        <div className="text-sm font-medium">New actions</div>
        {actions.map((a, i) => (
          <div key={i} className="grid grid-cols-12 gap-2">
            <input className="col-span-5 border rounded px-2 py-1.5 text-sm" placeholder="Action" value={a.action} onChange={(e) => setAction(i, 'action', e.target.value)} />
            <input className="col-span-3 border rounded px-2 py-1.5 text-sm" placeholder="Owner" value={a.owner} onChange={(e) => setAction(i, 'owner', e.target.value)} />
            <input type="date" className="col-span-2 border rounded px-2 py-1.5 text-sm" value={a.dueDate} onChange={(e) => setAction(i, 'dueDate', e.target.value)} />
            <select className="col-span-2 border rounded px-2 py-1.5 text-sm" value={a.kind} onChange={(e) => setAction(i, 'kind', e.target.value)}>
              <option value="corrective">Corrective</option>
              <option value="preventive">Preventive</option>
            </select>
          </div>
        ))}
        <button type="button" className="text-sm text-blue-600" onClick={() => setActions((l) => [...l, { action: '', owner: '', dueDate: due, kind: 'corrective' }])}>
          + Add another action
        </button>
      </div>
    </Shell>
  );
}
