'use client';

import { dateText, dateTimeText } from '@/lib/date-text';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowRight, CheckCircle2, Download, MinusCircle, Plus, RefreshCw, XCircle } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import {
  ItAdminService,
  type ComplianceControlDto,
  type ComplianceControlsDto,
  type ComplianceViolationDto,
  type ControlState,
} from '@/services/it-admin.service';

const STATE: Record<ControlState, { label: string; cls: string; Icon: typeof CheckCircle2 }> = {
  pass: { label: 'Pass', cls: 'bg-green-50 text-green-700 border-green-200', Icon: CheckCircle2 },
  attention: { label: 'Needs attention', cls: 'bg-yellow-50 text-yellow-800 border-yellow-200', Icon: AlertTriangle },
  fail: { label: 'Fail', cls: 'bg-red-50 text-red-700 border-red-200', Icon: XCircle },
  not_applicable: { label: 'Not applicable', cls: 'bg-gray-50 text-gray-600 border-gray-200', Icon: MinusCircle },
};

/** Control state as an icon and a word, never colour alone. */
function StateBadge({ state }: { state: ControlState }) {
  const s = STATE[state];
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-xs font-medium whitespace-nowrap ${s.cls}`}>
      <s.Icon className="w-3.5 h-3.5" />
      {s.label}
    </span>
  );
}

const SEVERITIES = ['Low', 'Medium', 'High', 'Critical'];
const today = () => new Date().toISOString().slice(0, 10);
const day = (iso?: string) => (iso ? dateText(iso) : '-');
const overdue = (v: ComplianceViolationDto) => v.status !== 'Resolved' && !!v.dueDate && new Date(v.dueDate) < new Date();

function FindingForm({
  controls,
  onSaved,
  onCancel,
}: {
  controls: ComplianceControlDto[];
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [control, setControl] = useState('');
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState('Medium');
  const [affectedEntity, setAffectedEntity] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!description.trim()) return setError('Describe the finding.');
    if (dueDate && dueDate < today()) return setError('The due date is in the past.');
    const c = controls.find((x) => x.key === control);
    setSaving(true);
    setError(null);
    try {
      await ItAdminService.createComplianceViolation({
        requirementId: c?.key,
        requirement: c?.title ?? 'Other',
        category: c?.area ?? 'Governance',
        description: description.trim(),
        severity,
        status: 'Open',
        affectedEntity: affectedEntity.trim() || undefined,
        assignedTo: assignedTo.trim() || undefined,
        dueDate: dueDate || undefined,
      });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the finding');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="border border-gray-200 rounded-lg p-3 mb-3 grid grid-cols-1 md:grid-cols-2 gap-2 text-sm">
      <label className="flex flex-col gap-1">
        <span className="text-gray-700">Control</span>
        <select value={control} onChange={(e) => setControl(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg">
          <option value="">Other (not one of the checked controls)</option>
          {controls.map((c) => (
            <option key={c.key} value={c.key}>
              {c.title}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-gray-700">Severity</span>
        <select value={severity} onChange={(e) => setSeverity(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg">
          {SEVERITIES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 md:col-span-2">
        <span className="text-gray-700">What was found</span>
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} className="px-3 py-2 border border-gray-300 rounded-lg" />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-gray-700">Affected system or record</span>
        <input value={affectedEntity} onChange={(e) => setAffectedEntity(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg" />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-gray-700">Owner</span>
        <input value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg" />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-gray-700">Due date</span>
        <input type="date" min={today()} value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg" />
      </label>
      <div className="md:col-span-2 flex items-center justify-end gap-2">
        {error && <span className="text-red-700 mr-auto">{error}</span>}
        <button onClick={onCancel} className="px-3 py-2 border border-gray-300 rounded-lg">Cancel</button>
        <button onClick={() => void save()} disabled={saving} className="px-3 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50">
          {saving ? 'Saving…' : 'Record finding'}
        </button>
      </div>
    </div>
  );
}

export default function ComplianceAuditPage() {
  const [tab, setTab] = useState<'controls' | 'findings'>('controls');
  const [data, setData] = useState<ComplianceControlsDto | null>(null);
  const [findings, setFindings] = useState<ComplianceViolationDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'open' | 'all' | 'Resolved'>('open');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [c, v] = await Promise.all([ItAdminService.getComplianceControls(), ItAdminService.getComplianceViolations()]);
      setData(c);
      setFindings(Array.isArray(v) ? v : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load compliance data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const resolve = async (id: string) => {
    try {
      await ItAdminService.resolveComplianceViolation(id);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not resolve the finding');
    }
  };

  const controls = data?.controls ?? [];
  const count = (s: ControlState) => controls.filter((c) => c.state === s).length;
  const shownFindings = useMemo(
    () =>
      findings.filter((f) =>
        statusFilter === 'all' ? true : statusFilter === 'open' ? f.status !== 'Resolved' : f.status === 'Resolved',
      ),
    [findings, statusFilter],
  );
  const openFindings = findings.filter((f) => f.status !== 'Resolved').length;

  const exportControls = () =>
    exportToCsv(
      'security-controls',
      controls.map((c) => ({
        control: c.title,
        area: c.area,
        state: STATE[c.state].label,
        evidence: c.evidence,
        references: (c.references ?? []).join('; '),
        fix: c.fix ?? '',
        checkedAt: data?.checkedAt ?? '',
      })),
    );

  return (
    <div className="min-h-screen bg-gray-50 px-3 py-2 w-full max-w-full">
      <div className="mb-3 flex items-center gap-2">
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-gray-900">Compliance</h1>
          <p className="text-sm text-gray-500 mt-1">
            Security controls checked live against this company&apos;s settings, and the findings your team records.
          </p>
        </div>
        <button onClick={() => void load()} disabled={loading} className="px-3 py-2 border border-gray-300 bg-white rounded-lg text-sm font-medium flex items-center gap-2 disabled:opacity-50">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Check again
        </button>
        <button onClick={exportControls} disabled={!controls.length} className="px-3 py-2 border border-gray-300 bg-white rounded-lg text-sm font-medium flex items-center gap-2 disabled:opacity-50">
          <Download className="w-4 h-4" /> Export evidence
        </button>
      </div>

      {error && <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>}

      {data && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mb-3">
          <div className="bg-white rounded-xl border border-gray-200 p-3">
            <p className="text-sm text-gray-600">Controls passing</p>
            <p className="text-2xl font-bold text-gray-900">{data.score === null ? '-' : `${data.score}%`}</p>
            <p className="text-xs text-gray-500">of those that apply</p>
          </div>
          {(['pass', 'attention', 'fail'] as ControlState[]).map((s) => (
            <div key={s} className="bg-white rounded-xl border border-gray-200 p-3">
              <StateBadge state={s} />
              <p className="text-2xl font-bold text-gray-900 mt-1">{count(s)}</p>
            </div>
          ))}
          <div className="bg-white rounded-xl border border-gray-200 p-3">
            <p className="text-sm text-gray-600">Open findings</p>
            <p className="text-2xl font-bold text-gray-900">{openFindings}</p>
            <p className="text-xs text-gray-500">{findings.filter(overdue).length} past due</p>
          </div>
        </div>
      )}

      <div className="flex gap-1 mb-3 border-b border-gray-200">
        {(['controls', 'findings'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px ${tab === t ? 'border-blue-600 text-blue-700' : 'border-transparent text-gray-600 hover:text-gray-900'}`}
          >
            {t === 'controls' ? 'Controls' : `Findings (${openFindings} open)`}
          </button>
        ))}
      </div>

      {tab === 'controls' && data && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-500 border-b border-gray-200">
                <th className="py-2 px-3">Control</th>
                <th className="py-2 px-3">Result</th>
                <th className="py-2 px-3">Evidence</th>
                <th className="py-2 px-3">Supports</th>
              </tr>
            </thead>
            <tbody>
              {controls.map((c) => (
                <tr key={c.key} className="border-b border-gray-100 align-top">
                  <td className="py-2 px-3">
                    <p className="font-medium text-gray-900">{c.title}</p>
                    <p className="text-xs text-gray-500">{c.area}</p>
                  </td>
                  <td className="py-2 px-3">
                    <StateBadge state={c.state} />
                  </td>
                  <td className="py-2 px-3 text-gray-700">
                    <p>{c.evidence}</p>
                    {c.fix && <p className="text-xs text-gray-600 mt-1">To fix: {c.fix}</p>}
                    {c.fixHref && (
                      <Link href={c.fixHref} className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline">
                        Open setting <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    )}
                  </td>
                  <td className="py-2 px-3 text-xs text-gray-600 whitespace-nowrap">{(c.references ?? []).join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="px-3 py-2 text-xs text-gray-500">
            Checked {dateTimeText(data.checkedAt)}. The clause references show which audit questions a control helps answer; they are not a
            certification.
          </p>
        </div>
      )}

      {tab === 'findings' && (
        <div className="bg-white rounded-xl border border-gray-200 p-3">
          <div className="flex items-center gap-2 mb-3">
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} className="px-3 py-2 border border-gray-300 rounded-lg text-sm" aria-label="Status">
              <option value="open">Open</option>
              <option value="Resolved">Resolved</option>
              <option value="all">All</option>
            </select>
            <button onClick={() => setAdding(true)} className="ml-auto px-3 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium flex items-center gap-1">
              <Plus className="w-4 h-4" /> Record finding
            </button>
          </div>
          {adding && (
            <FindingForm
              controls={controls}
              onCancel={() => setAdding(false)}
              onSaved={() => {
                setAdding(false);
                void load();
              }}
            />
          )}
          {shownFindings.length === 0 ? (
            <p className="text-sm text-gray-500">No findings here.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-gray-500 border-b border-gray-200">
                  <th className="py-2 pr-3">Finding</th>
                  <th className="py-2 pr-3">Control</th>
                  <th className="py-2 pr-3">Severity</th>
                  <th className="py-2 pr-3">Owner</th>
                  <th className="py-2 pr-3">Recorded</th>
                  <th className="py-2 pr-3">Due</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3" />
                </tr>
              </thead>
              <tbody>
                {shownFindings.map((f) => (
                  <tr key={f.id} className="border-b border-gray-100 align-top">
                    <td className="py-2 pr-3 text-gray-900">
                      {f.description || '-'}
                      {f.affectedEntity && <p className="text-xs text-gray-500">{f.affectedEntity}</p>}
                    </td>
                    <td className="py-2 pr-3 text-gray-700">{f.requirement || f.category}</td>
                    <td className="py-2 pr-3 text-gray-700">{f.severity}</td>
                    <td className="py-2 pr-3 text-gray-700">{f.assignedTo || '-'}</td>
                    <td className="py-2 pr-3 text-gray-700">
                      {day(f.detectedAt ?? f.createdAt)}
                      {f.detectedBy && <p className="text-xs text-gray-500">by {f.detectedBy}</p>}
                    </td>
                    <td className="py-2 pr-3 text-gray-700">
                      {day(f.dueDate)}
                      {overdue(f) && (
                        <span className="ml-1 inline-flex items-center gap-1 text-xs text-red-700">
                          <AlertTriangle className="w-3.5 h-3.5" /> past due
                        </span>
                      )}
                    </td>
                    <td className="py-2 pr-3 text-gray-700">
                      {f.status}
                      {f.resolvedAt && <p className="text-xs text-gray-500">{day(f.resolvedAt)}</p>}
                    </td>
                    <td className="py-2 pr-3">
                      {f.status !== 'Resolved' && (
                        <button onClick={() => void resolve(f.id)} className="px-2 py-1 border border-gray-300 rounded text-xs font-medium hover:bg-gray-50">
                          Resolve
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
