'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus, RefreshCw, Trash2, Zap } from 'lucide-react';
import { Shell } from '@/components/sales/DialogShell';
import {
  afterSalesRequests,
  fmtDateTime,
  humanise,
  SLA_LABEL,
  SLA_TONE,
  SlaDashboard as Dash,
  SlaPolicy,
  SR_PRIORITIES,
  SR_TYPES,
  SrPriority,
} from '@/services/after-sales-requests.service';

const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm';

function PolicyDialog({ policy, onClose, onSaved }: { policy: SlaPolicy | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    name: policy?.slaName ?? '',
    description: policy?.description ?? '',
    priority: (policy?.priority ?? 'high') as SrPriority,
    serviceType: policy?.serviceType ?? '',
    response: String(policy?.responseTimeHours ?? 4),
    resolution: String(policy?.resolutionTimeHours ?? 24),
    businessHours: policy?.resolutionBusinessHours ?? false,
    isActive: policy?.isActive ?? true,
  });
  const [steps, setSteps] = useState(
    (policy?.escalationRules ?? [
      { level: 1, atPercent: 0.75, notifyTo: 'Service supervisor' },
      { level: 2, atPercent: 1, notifyTo: 'Service manager' },
    ]).map((s) => ({ level: String(s.level), percent: String(Math.round(s.atPercent * 100)), notifyTo: s.notifyTo ?? '' })),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await afterSalesRequests.savePolicy(policy?.id ?? null, {
        name: (f.name ?? '').trim(),
        description: (f.description ?? '').trim() || undefined,
        priority: f.priority,
        serviceType: f.serviceType || undefined,
        responseTimeHours: Number(f.response),
        resolutionTimeHours: Number(f.resolution),
        businessHours: f.businessHours,
        isActive: f.isActive,
        escalationRules: steps
          .filter((s) => s.level && s.percent)
          .map((s) => ({ level: Number(s.level), atPercent: Number(s.percent) / 100, notifyTo: (s.notifyTo ?? '').trim() || undefined })),
      });
      onSaved();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell title={policy ? `Edit ${policy.slaCode}` : 'New SLA policy'} onClose={onClose} onSubmit={submit} submitLabel="Save" busy={busy} error={error} wide>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">
          Name
          <input className={input} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </label>
        <label className="text-sm">
          Description
          <input className={input} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </label>
      </div>
      <div className="grid grid-cols-4 gap-3">
        <label className="text-sm">
          Priority
          <select className={input} value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value as SrPriority })}>
            {SR_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Service type
          <select className={input} value={f.serviceType} onChange={(e) => setF({ ...f, serviceType: e.target.value })}>
            <option value="">Any</option>
            {SR_TYPES.map((p) => (
              <option key={p} value={p}>
                {humanise(p)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Respond within (h)
          <input type="number" min={1} className={input} value={f.response} onChange={(e) => setF({ ...f, response: e.target.value })} />
        </label>
        <label className="text-sm">
          Resolve within (h)
          <input type="number" min={1} className={input} value={f.resolution} onChange={(e) => setF({ ...f, resolution: e.target.value })} />
        </label>
      </div>
      <div className="flex gap-6 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={f.businessHours} onChange={(e) => setF({ ...f, businessHours: e.target.checked })} /> Count business hours only (Mon-Sat 09-18)
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} /> Active
        </label>
      </div>
      <div>
        <div className="flex justify-between items-center">
          <p className="text-sm font-medium">Escalation steps</p>
          <button type="button" className="text-xs text-blue-600 flex items-center gap-1" onClick={() => setSteps((s) => [...s, { level: String(s.length + 1), percent: '100', notifyTo: '' }])}>
            <Plus className="h-3 w-3" /> Add step
          </button>
        </div>
        {steps.map((s, i) => (
          <div key={i} className="grid grid-cols-12 gap-2 mt-1 items-center text-sm">
            <span className="col-span-1 text-gray-500">L</span>
            <input type="number" min={1} max={5} className={`${input} col-span-2`} value={s.level} onChange={(e) => setSteps((x) => x.map((y, j) => (j === i ? { ...y, level: e.target.value } : y)))} />
            <span className="col-span-2 text-right text-gray-500">at % of time</span>
            <input type="number" min={10} max={300} className={`${input} col-span-2`} value={s.percent} onChange={(e) => setSteps((x) => x.map((y, j) => (j === i ? { ...y, percent: e.target.value } : y)))} />
            <input className={`${input} col-span-4`} placeholder="Notify / hand to" value={s.notifyTo} onChange={(e) => setSteps((x) => x.map((y, j) => (j === i ? { ...y, notifyTo: e.target.value } : y)))} />
            <button type="button" aria-label="Remove step" className="col-span-1 text-red-600" onClick={() => setSteps((x) => x.filter((_, j) => j !== i))}>
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </Shell>
  );
}

/** SLA performance of after-sales service requests, the watch list, escalations and SLA policies. */
export function SlaDashboard({ compact = false }: { compact?: boolean }) {
  const [d, setD] = useState<Dash | null>(null);
  const [policies, setPolicies] = useState<SlaPolicy[]>([]);
  const [defaults, setDefaults] = useState<Record<string, { response: number; resolution: number }>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<SlaPolicy | 'new' | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dash, pol] = await Promise.all([afterSalesRequests.slaDashboard(), afterSalesRequests.policies()]);
      setD(dash);
      setPolicies(pol.policies);
      setDefaults(pol.defaults);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const runEscalations = async () => {
    try {
      const res = await afterSalesRequests.runEscalations();
      setNotice((res.escalated ?? []).length ? `Escalated ${(res.escalated ?? []).join(', ')}` : `No escalations due (${res.checked} open checked)`);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const removePolicy = async (p: SlaPolicy) => {
    if (!window.confirm(`Remove ${p.slaName}?`)) return;
    try {
      const res = await afterSalesRequests.removePolicy(p.id);
      setNotice(res.deactivated ? `${p.slaName} is used by requests, so it was deactivated` : `${p.slaName} removed`);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {!compact && (
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Service SLA Dashboard</h1>
            <p className="text-sm text-gray-600">Response and resolution SLAs, requests at risk and escalations</p>
          </div>
        )}
        <div className="flex gap-2">
          <button onClick={load} className="px-3 py-2 text-sm border rounded-lg flex items-center gap-1">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button onClick={runEscalations} className="px-3 py-2 text-sm border rounded-lg flex items-center gap-1">
            <Zap className="h-4 w-4" /> Run escalations
          </button>
        </div>
      </div>
      {notice && <p className="text-sm text-green-700">{notice}</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}
      {d && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3">
            {[
              ['Open', d.openRequests, ''],
              ['At risk', d.atRisk, d.atRisk ? 'text-amber-600' : ''],
              ['Breached (open)', d.breachedOpen, d.breachedOpen ? 'text-red-600' : ''],
              ['Escalated', d.escalatedOpen, d.escalatedOpen ? 'text-purple-600' : ''],
              ['Resolution SLA met', d.slaComplianceRate != null ? `${d.slaComplianceRate}%` : '-', ''],
              ['Response SLA met', d.responseComplianceRate != null ? `${d.responseComplianceRate}%` : '-', ''],
              ['Avg. response', `${d.averageResponseHours} h`, ''],
              ['Avg. resolution', `${d.averageResolutionHours} h`, ''],
            ].map(([k, v, tone]) => (
              <div key={String(k)} className="bg-white border rounded-lg p-3">
                <p className="text-xs text-gray-500">{k}</p>
                <p className={`text-lg font-semibold ${tone || 'text-gray-900'}`}>{v}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            <div className="bg-white border rounded-lg p-3 lg:col-span-2">
              <h2 className="font-semibold mb-2">Watch list: at risk, breached or escalated</h2>
              {(d.watchList ?? []).length === 0 ? (
                <p className="text-sm text-gray-500 py-4">Nothing at risk right now.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-gray-500 border-b">
                      {['Request', 'Customer', 'Priority', 'SLA', 'Due', 'Escalation', 'Technician'].map((h) => (
                        <th key={h} className="py-1 pr-2 font-medium">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(d.watchList ?? []).map((r) => (
                      <tr key={r.id} className="border-b last:border-0">
                        <td className="py-1 pr-2">
                          <Link className="text-blue-600 hover:underline" href={`/after-sales-service/service-requests/view/${r.id}`}>
                            {r.requestNumber}
                          </Link>
                        </td>
                        <td className="py-1 pr-2">{r.customerName}</td>
                        <td className="py-1 pr-2 capitalize">{r.priority}</td>
                        <td className="py-1 pr-2">
                          <span className={`text-xs px-2 py-0.5 rounded ${SLA_TONE[r.slaStatus]}`}>{SLA_LABEL[r.slaStatus]}</span>
                        </td>
                        <td className="py-1 pr-2 text-xs">{fmtDateTime(r.slaResolutionDue)}</td>
                        <td className="py-1 pr-2 text-xs">{r.escalationLevel ? `L${r.escalationLevel} ${r.escalatedTo ?? ''}` : '-'}</td>
                        <td className="py-1 pr-2">{r.assignedTechnician ?? '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            <div className="bg-white border rounded-lg p-3">
              <h2 className="font-semibold mb-2">By priority</h2>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-gray-500 border-b">
                    <th className="py-1">Priority</th>
                    <th>Open</th>
                    <th>Breached</th>
                    <th>Met</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(d.byPriority).map(([p, v]) => (
                    <tr key={p} className="border-b last:border-0">
                      <td className="py-1 capitalize">{p}</td>
                      <td>{v.open}</td>
                      <td className={v.breached ? 'text-red-600' : ''}>{v.breached}</td>
                      <td>{v.compliance != null ? `${v.compliance}%` : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {!compact && (
        <div className="bg-white border rounded-lg p-3">
          <div className="flex justify-between items-center mb-2">
            <h2 className="font-semibold">SLA policies</h2>
            <button onClick={() => setEditing('new')} className="px-3 py-1.5 text-sm rounded-lg bg-blue-600 text-white flex items-center gap-1">
              <Plus className="h-4 w-4" /> New policy
            </button>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-500 border-b">
                {['Code', 'Name', 'Priority', 'Service type', 'Respond', 'Resolve', 'Escalation', 'Active', ''].map((h) => (
                  <th key={h} className="py-1 pr-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {policies.map((p) => (
                <tr key={p.id} className="border-b last:border-0">
                  <td className="py-1 pr-2">{p.slaCode}</td>
                  <td className="py-1 pr-2">{p.slaName}</td>
                  <td className="py-1 pr-2 capitalize">{p.priority}</td>
                  <td className="py-1 pr-2">{p.serviceType ? humanise(p.serviceType) : 'Any'}</td>
                  <td className="py-1 pr-2">{p.responseTimeHours} h</td>
                  <td className="py-1 pr-2">
                    {p.resolutionTimeHours} h{p.resolutionBusinessHours ? ' (business)' : ''}
                  </td>
                  <td className="py-1 pr-2 text-xs">
                    {(p.escalationRules ?? []).map((s) => `L${s.level}@${Math.round(s.atPercent * 100)}%`).join(', ') || 'Default'}
                  </td>
                  <td className="py-1 pr-2">{p.isActive ? 'Yes' : 'No'}</td>
                  <td className="py-1 pr-2 text-right whitespace-nowrap">
                    <button onClick={() => setEditing(p)} className="text-blue-600 text-xs mr-2">
                      Edit
                    </button>
                    <button onClick={() => removePolicy(p)} className="text-red-600 text-xs">
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-xs text-gray-500 mt-2">
            Without a policy for a priority the defaults apply:{' '}
            {Object.entries(defaults)
              .map(([k, v]) => `${k} ${v.response}h / ${v.resolution}h`)
              .join(' · ')}
            ; escalation L1 at 75%, L2 at 100% of the resolution time.
          </p>
        </div>
      )}

      {editing && (
        <PolicyDialog
          policy={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
    </div>
  );
}
