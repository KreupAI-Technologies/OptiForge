'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, CheckCircle, Clock, DollarSign, Download, Edit, Eye, FileText, Plus, Trash2, TrendingUp, Upload,
  Users, X, XCircle,
} from 'lucide-react';
import { projectManagementService, type Project } from '@/services/ProjectManagementService';
import { exportToCsv } from '@/lib/export';
import { parseCsv } from '@/lib/import';
import { toCsv } from '@/lib/csv';
import { EmployeeOptions } from '@/components/ui/EmployeeOptions';
import {
  LABOR_CATEGORIES, LABOR_SHIFTS, LaborEntry, laborApi, laborErrorMessage, laborStats, laborTemplateRows,
} from '@/components/project-management/labor-entries';

type FormState = {
  date: string; projectId: string; workPackage: string; laborCategory: string; shift: string;
  workersDeployed: string; hoursWorked: string; overtimeHours: string; plannedManhours: string;
  hourlyRate: string; overtimeRate: string; supervisor: string; workDescription: string; remarks: string;
};

const today = () => new Date().toISOString().slice(0, 10);
const emptyForm = (): FormState => ({
  date: today(), projectId: '', workPackage: '', laborCategory: 'Skilled', shift: 'Day', workersDeployed: '',
  hoursWorked: '8', overtimeHours: '0', plannedManhours: '', hourlyRate: '', overtimeRate: '', supervisor: '',
  workDescription: '', remarks: '',
});
const formFrom = (e: LaborEntry): FormState => ({
  date: e.date, projectId: e.projectId, workPackage: e.workPackage, laborCategory: e.laborCategory, shift: e.shift,
  workersDeployed: String(e.workersDeployed), hoursWorked: String(e.hoursWorked), overtimeHours: String(e.overtimeHours),
  plannedManhours: String(e.plannedManhours), hourlyRate: String(e.hourlyRate), overtimeRate: String(e.overtimeRate),
  supervisor: e.supervisor, workDescription: e.workDescription, remarks: e.remarks,
});
const payload = (f: FormState) => ({
  date: f.date, projectId: f.projectId, workPackage: (f.workPackage ?? '').trim(), laborCategory: f.laborCategory, shift: f.shift,
  workersDeployed: Number(f.workersDeployed) || 0, hoursWorked: Number(f.hoursWorked) || 0,
  overtimeHours: Number(f.overtimeHours) || 0, plannedManhours: Number(f.plannedManhours) || 0,
  hourlyRate: Number(f.hourlyRate) || 0, overtimeRate: Number(f.overtimeRate) || 0,
  supervisor: f.supervisor, workDescription: (f.workDescription ?? '').trim(), remarks: (f.remarks ?? '').trim(),
});

const inr = (x: number) => `₹${x.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const inputCls = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent';
const statusCls: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-800',
  approved: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-800',
};
const PAGE_SIZE = 15;

export default function LaborTrackingPage() {
  const [entries, setEntries] = useState<LaborEntry[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const [search, setSearch] = useState('');
  const [filterProject, setFilterProject] = useState('all');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterFrom, setFilterFrom] = useState('');
  const [filterTo, setFilterTo] = useState('');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<LaborEntry | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [viewing, setViewing] = useState<LaborEntry | null>(null);
  const [deciding, setDeciding] = useState<{ entry: LaborEntry; action: 'approve' | 'reject' } | null>(null);
  const [decisionNotes, setDecisionNotes] = useState('');
  const [deciderError, setDeciderError] = useState<string | null>(null);

  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const load = async () => {
    setLoadError(null);
    try {
      setEntries(await laborApi.list());
    } catch (err) {
      setLoadError(laborErrorMessage(err, 'Could not load labour entries'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    projectManagementService.getProjects().then((p) => setProjects(Array.isArray(p) ? p : [])).catch(() => setProjects([]));
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) =>
      (!q || [e.projectName, e.workPackage, e.workDescription, e.supervisor].some((v) => v.toLowerCase().includes(q))) &&
      (filterProject === 'all' || e.projectId === filterProject) &&
      (filterCategory === 'all' || e.laborCategory === filterCategory) &&
      (filterStatus === 'all' || e.status === filterStatus) &&
      (!filterFrom || e.date >= filterFrom) &&
      (!filterTo || e.date <= filterTo));
  }, [entries, search, filterProject, filterCategory, filterStatus, filterFrom, filterTo]);

  useEffect(() => setPage(1), [search, filterProject, filterCategory, filterStatus, filterFrom, filterTo]);

  const stats = laborStats(filtered);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const shown = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const projectOptions = useMemo(() => {
    const map = new Map(projects.map((p) => [p.id, p.projectCode ? `${p.projectCode} - ${p.name}` : p.name]));
    entries.forEach((e) => { if (e.projectId && !map.has(e.projectId)) map.set(e.projectId, e.projectName || e.projectId); });
    return Array.from(map, ([id, label]) => ({ id, label })).sort((a, b) => (a.label ?? '').localeCompare(b.label ?? ''));
  }, [projects, entries]);

  // Live preview of what the server will compute.
  const preview = useMemo(() => {
    const p = payload(form);
    const manhours = p.workersDeployed * (p.hoursWorked + p.overtimeHours);
    return {
      manhours,
      cost: p.workersDeployed * (p.hoursWorked * p.hourlyRate + p.overtimeHours * p.overtimeRate),
      variance: manhours - p.plannedManhours,
    };
  }, [form]);

  const set = (k: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const openAdd = () => { setEditing(null); setForm(emptyForm()); setFormError(null); setFormOpen(true); };
  const openEdit = (e: LaborEntry) => { setEditing(e); setForm(formFrom(e)); setFormError(null); setFormOpen(true); };

  const save = async () => {
    if (!form.projectId || !form.workPackage.trim() || !(Number(form.workersDeployed) > 0)) {
      setFormError('Project, work package and number of workers are required.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      if (editing) await laborApi.update(editing.id, payload(form));
      else await laborApi.create(payload(form));
      setFormOpen(false);
      setNotice({ kind: 'ok', text: editing ? 'Entry updated and sent for approval.' : 'Entry added; it is pending approval.' });
      await load();
    } catch (err) {
      setFormError(laborErrorMessage(err, 'Could not save the entry'));
    } finally {
      setSaving(false);
    }
  };

  const decide = async () => {
    if (!deciding) return;
    if (deciding.action === 'reject' && !decisionNotes.trim()) {
      setDeciderError('Give a reason for rejecting these hours.');
      return;
    }
    setDeciderError(null);
    try {
      if (deciding.action === 'approve') await laborApi.approve(deciding.entry.id, decisionNotes.trim());
      else await laborApi.reject(deciding.entry.id, decisionNotes.trim());
      setNotice({ kind: 'ok', text: deciding.action === 'approve' ? 'Hours approved.' : 'Hours rejected.' });
      setDeciding(null);
      await load();
    } catch (err) {
      setDeciderError(laborErrorMessage(err, 'Could not record the decision'));
    }
  };

  const remove = async (e: LaborEntry) => {
    if (!window.confirm(`Delete the ${e.date} entry for ${e.workPackage}?`)) return;
    try {
      await laborApi.remove(e.id);
      setNotice({ kind: 'ok', text: 'Entry deleted.' });
      await load();
    } catch (err) {
      setNotice({ kind: 'error', text: laborErrorMessage(err, 'Could not delete the entry') });
    }
  };

  const runImport = async () => {
    if (!importFile) return;
    setImporting(true);
    setImportError(null);
    try {
      const rows = await parseCsv(importFile);
      if (!rows.length) throw new Error('The file has no data rows under the header.');
      const res = await laborApi.importRows(rows);
      setImportOpen(false);
      setImportFile(null);
      setNotice({ kind: 'ok', text: `${res.created} entries imported; they are pending approval.` });
      await load();
    } catch (err) {
      setImportError(laborErrorMessage(err, 'Import failed'));
    } finally {
      setImporting(false);
    }
  };

  const downloadTemplate = () => {
    const code = projects.find((p) => p.projectCode)?.projectCode;
    const url = URL.createObjectURL(new Blob([toCsv(laborTemplateRows(code))], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'labour-entries-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportRows = () => exportToCsv(`labour-entries-${today()}`, filtered, [
    { key: 'date', label: 'Date' }, { key: 'projectName', label: 'Project' }, { key: 'workPackage', label: 'Work Package' },
    { key: 'laborCategory', label: 'Category' }, { key: 'shift', label: 'Shift' }, { key: 'workersDeployed', label: 'Workers' },
    { key: 'hoursWorked', label: 'Hours' }, { key: 'overtimeHours', label: 'Overtime' },
    { key: 'totalManhours', label: 'Manhours' }, { key: 'plannedManhours', label: 'Planned Manhours' },
    { key: 'variance', label: 'Variance' }, { key: 'hourlyRate', label: 'Hourly Rate' }, { key: 'overtimeRate', label: 'Overtime Rate' },
    { key: 'totalCost', label: 'Cost' }, { key: 'efficiency', label: 'Efficiency %' }, { key: 'supervisor', label: 'Supervisor' },
    { key: 'status', label: 'Status' }, { key: 'createdBy', label: 'Entered By' }, { key: 'approvedBy', label: 'Approved By' },
    { key: 'decisionNotes', label: 'Decision Notes' },
  ]);

  return (
    <div className="p-6 space-y-3">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Labor & Manhours Tracking</h1>
          <p className="text-gray-600 mt-1">Daily crew hours per project, with cost and approval</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => { setImportOpen(true); setImportError(null); }} className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700">
            <Upload className="h-4 w-4" /> Bulk Upload
          </button>
          <button onClick={exportRows} disabled={!filtered.length} className="flex items-center gap-2 px-4 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700 disabled:opacity-50">
            <Download className="h-4 w-4" /> Export
          </button>
          <button onClick={openAdd} className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
            <Plus className="h-4 w-4" /> Add Entry
          </button>
        </div>
      </div>

      {notice && (
        <div className={`flex justify-between items-start rounded-lg border px-4 py-2 text-sm ${notice.kind === 'ok' ? 'border-green-200 bg-green-50 text-green-800' : 'border-red-200 bg-red-50 text-red-700'}`}>
          <span className="whitespace-pre-line">{notice.text}</span>
          <button onClick={() => setNotice(null)} aria-label="Dismiss"><X className="h-4 w-4" /></button>
        </div>
      )}
      {loadError && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{loadError}</div>}

      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2">
        <Stat label="Entries" value={String(stats.entries)} icon={<FileText className="h-7 w-7 text-blue-600" />} />
        <Stat label="Worker-days" value={String(stats.workerDays)} icon={<Users className="h-7 w-7 text-green-600" />} />
        <Stat label="Manhours" value={`${stats.manhours}h`} icon={<Clock className="h-7 w-7 text-purple-600" />} />
        <Stat label="Overtime" value={`${stats.overtimeHours}h`} icon={<AlertTriangle className="h-7 w-7 text-orange-600" />} />
        <Stat label="Cost" value={inr(stats.cost)} icon={<DollarSign className="h-7 w-7 text-cyan-600" />} />
        <Stat
          label="Efficiency (plan / actual)"
          value={stats.efficiency === null ? '—' : `${stats.efficiency}%`}
          icon={<TrendingUp className="h-7 w-7 text-indigo-600" />}
        />
        <Stat label="Pending approval" value={String(stats.pending)} icon={<CheckCircle className="h-7 w-7 text-yellow-600" />} />
      </div>

      <div className="bg-white p-3 rounded-lg border border-gray-200 grid grid-cols-1 md:grid-cols-6 gap-2">
        <input className={inputCls} placeholder="Search project, work package, supervisor" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className={inputCls} value={filterProject} onChange={(e) => setFilterProject(e.target.value)}>
          <option value="all">All projects</option>
          {projectOptions.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
        <select className={inputCls} value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)}>
          <option value="all">All categories</option>
          {LABOR_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select className={inputCls} value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
          <option value="all">All statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
        <input type="date" className={inputCls} value={filterFrom} onChange={(e) => setFilterFrom(e.target.value)} title="From date" />
        <input type="date" className={inputCls} value={filterTo} onChange={(e) => setFilterTo(e.target.value)} title="To date" />
      </div>

      <div className="bg-white rounded-lg border border-gray-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200 text-xs uppercase text-gray-500">
            <tr>
              <th className="px-3 py-2 text-left">Date / Project</th>
              <th className="px-3 py-2 text-left">Work package</th>
              <th className="px-3 py-2 text-left">Crew</th>
              <th className="px-3 py-2 text-right">Manhours</th>
              <th className="px-3 py-2 text-right">Cost</th>
              <th className="px-3 py-2 text-right">Efficiency</th>
              <th className="px-3 py-2 text-left">Status</th>
              <th className="px-3 py-2 text-center">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading && <tr><td colSpan={8} className="px-3 py-6 text-center text-gray-500">Loading…</td></tr>}
            {!loading && shown.length === 0 && (
              <tr><td colSpan={8} className="px-3 py-6 text-center text-gray-500">No labour entries match these filters.</td></tr>
            )}
            {shown.map((e) => (
              <tr key={e.id} className="hover:bg-gray-50">
                <td className="px-3 py-2">
                  <div className="font-medium text-gray-900">{e.date}</div>
                  <div className="text-xs text-gray-500">{e.projectName}</div>
                </td>
                <td className="px-3 py-2">
                  <div className="text-gray-900">{e.workPackage}</div>
                  <div className="text-xs text-gray-500">{e.workDescription}</div>
                </td>
                <td className="px-3 py-2">
                  <div className="text-gray-900">{e.workersDeployed} × {e.laborCategory}</div>
                  <div className="text-xs text-gray-500">
                    {e.shift} shift · {e.hoursWorked}h{e.overtimeHours > 0 ? ` + ${e.overtimeHours}h OT` : ''}
                    {e.supervisor ? ` · ${e.supervisor}` : ''}
                  </div>
                </td>
                <td className="px-3 py-2 text-right">
                  <div className="font-medium text-gray-900">{e.totalManhours}h</div>
                  {e.plannedManhours > 0 && (
                    <div className={`text-xs ${e.variance > 0 ? 'text-red-600' : 'text-green-600'}`}>
                      plan {e.plannedManhours}h ({e.variance > 0 ? '+' : ''}{e.variance}h)
                    </div>
                  )}
                </td>
                <td className="px-3 py-2 text-right">
                  <div className="font-medium text-gray-900">{inr(e.totalCost)}</div>
                  {e.hourlyRate > 0 && <div className="text-xs text-gray-500">@{inr(e.hourlyRate)}/h</div>}
                </td>
                <td className="px-3 py-2 text-right">{e.plannedManhours > 0 ? `${e.efficiency}%` : '—'}</td>
                <td className="px-3 py-2">
                  <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium capitalize ${statusCls[e.status]}`}>{e.status}</span>
                </td>
                <td className="px-3 py-2">
                  <div className="flex justify-center gap-1">
                    <IconBtn title="View" onClick={() => setViewing(e)}><Eye className="h-4 w-4 text-gray-600" /></IconBtn>
                    {e.status !== 'approved' && (
                      <IconBtn title={e.status === 'rejected' ? 'Correct and resubmit' : 'Edit'} onClick={() => openEdit(e)}>
                        <Edit className="h-4 w-4 text-blue-600" />
                      </IconBtn>
                    )}
                    {e.status === 'pending' && (
                      <>
                        <IconBtn title="Approve hours" onClick={() => { setDeciding({ entry: e, action: 'approve' }); setDecisionNotes(''); setDeciderError(null); }}>
                          <CheckCircle className="h-4 w-4 text-green-600" />
                        </IconBtn>
                        <IconBtn title="Reject hours" onClick={() => { setDeciding({ entry: e, action: 'reject' }); setDecisionNotes(''); setDeciderError(null); }}>
                          <XCircle className="h-4 w-4 text-red-600" />
                        </IconBtn>
                      </>
                    )}
                    {e.status !== 'approved' && (
                      <IconBtn title="Delete" onClick={() => remove(e)}><Trash2 className="h-4 w-4 text-gray-500" /></IconBtn>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {pages > 1 && (
          <div className="flex justify-between items-center px-3 py-2 border-t border-gray-200 text-sm text-gray-600">
            <span>{filtered.length} entries</span>
            <div className="flex gap-2">
              <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="px-3 py-1 border rounded disabled:opacity-40">Previous</button>
              <span className="px-2 py-1">Page {page} of {pages}</span>
              <button disabled={page >= pages} onClick={() => setPage(page + 1)} className="px-3 py-1 border rounded disabled:opacity-40">Next</button>
            </div>
          </div>
        )}
      </div>

      {formOpen && (
        <Dialog title={editing ? 'Edit labour entry' : 'Add labour entry'} onClose={() => setFormOpen(false)}>
          {editing?.status === 'rejected' && (
            <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded p-2">
              Rejected by {editing.rejectedBy}: {editing.decisionNotes}. Saving sends it back for approval.
            </p>
          )}
          {formError && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded p-2">{formError}</p>}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <Field label="Date *"><input type="date" className={inputCls} value={form.date} onChange={set('date')} /></Field>
            <Field label="Project *" wide>
              <select className={inputCls} value={form.projectId} onChange={set('projectId')}>
                <option value="">Select project</option>
                {projectOptions.filter((p) => p.id === form.projectId || projects.some((x) => x.id === p.id)).map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
            </Field>
            <Field label="Work package *" wide><input className={inputCls} value={form.workPackage} onChange={set('workPackage')} /></Field>
            <Field label="Category">
              <select className={inputCls} value={form.laborCategory} onChange={set('laborCategory')}>
                {LABOR_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Workers *"><input type="number" min={1} step={1} className={inputCls} value={form.workersDeployed} onChange={set('workersDeployed')} /></Field>
            <Field label="Hours per worker"><input type="number" min={0} max={24} step={0.5} className={inputCls} value={form.hoursWorked} onChange={set('hoursWorked')} /></Field>
            <Field label="Overtime per worker"><input type="number" min={0} max={24} step={0.5} className={inputCls} value={form.overtimeHours} onChange={set('overtimeHours')} /></Field>
            <Field label="Shift">
              <select className={inputCls} value={form.shift} onChange={set('shift')}>
                {LABOR_SHIFTS.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </Field>
            <Field label="Planned manhours"><input type="number" min={0} className={inputCls} value={form.plannedManhours} onChange={set('plannedManhours')} /></Field>
            <Field label="Hourly rate (₹)"><input type="number" min={0} className={inputCls} value={form.hourlyRate} onChange={set('hourlyRate')} /></Field>
            <Field label="Overtime rate (₹/h)"><input type="number" min={0} className={inputCls} value={form.overtimeRate} onChange={set('overtimeRate')} /></Field>
            <Field label="Supervisor">
              <select className={inputCls} value={form.supervisor} onChange={set('supervisor')}>
                <option value="">None</option>
                <EmployeeOptions value={form.supervisor} />
              </select>
            </Field>
            <Field label="Description" wide><input className={inputCls} value={form.workDescription} onChange={set('workDescription')} /></Field>
            <Field label="Remarks" wide><textarea rows={2} className={inputCls} value={form.remarks} onChange={set('remarks')} /></Field>
          </div>
          <p className="text-sm text-gray-600 bg-gray-50 rounded p-2">
            {preview.manhours}h total · {inr(preview.cost)}
            {Number(form.plannedManhours) > 0 ? ` · ${preview.variance > 0 ? '+' : ''}${preview.variance}h against plan` : ''}
          </p>
          <DialogActions onCancel={() => setFormOpen(false)} onConfirm={save} busy={saving} confirm={editing ? 'Save' : 'Add entry'} />
        </Dialog>
      )}

      {viewing && (
        <Dialog title={`${viewing.date} · ${viewing.projectName}`} onClose={() => setViewing(null)}>
          <dl className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
            {[
              ['Work package', viewing.workPackage],
              ['Category', viewing.laborCategory],
              ['Shift', viewing.shift],
              ['Workers', viewing.workersDeployed],
              ['Hours / OT per worker', `${viewing.hoursWorked}h / ${viewing.overtimeHours}h`],
              ['Manhours', `${viewing.totalManhours}h`],
              ['Planned', viewing.plannedManhours ? `${viewing.plannedManhours}h` : '—'],
              ['Variance', viewing.plannedManhours ? `${viewing.variance}h` : '—'],
              ['Efficiency', viewing.plannedManhours ? `${viewing.efficiency}%` : '—'],
              ['Rates', `${inr(viewing.hourlyRate)}/h, OT ${inr(viewing.overtimeRate)}/h`],
              ['Cost', inr(viewing.totalCost)],
              ['Supervisor', viewing.supervisor || '—'],
              ['Entered by', viewing.createdBy || '—'],
              ['Status', viewing.status],
              [viewing.status === 'rejected' ? 'Rejected by' : 'Approved by',
                viewing.status === 'rejected' ? viewing.rejectedBy : viewing.approvedBy || '—'],
            ].map(([k, v]) => (
              <div key={String(k)}>
                <dt className="text-gray-500">{k}</dt>
                <dd className="font-medium text-gray-900">{String(v)}</dd>
              </div>
            ))}
          </dl>
          {viewing.workDescription && <p className="text-sm"><span className="text-gray-500">Description: </span>{viewing.workDescription}</p>}
          {viewing.remarks && <p className="text-sm"><span className="text-gray-500">Remarks: </span>{viewing.remarks}</p>}
          {viewing.decisionNotes && <p className="text-sm"><span className="text-gray-500">Decision notes: </span>{viewing.decisionNotes}</p>}
        </Dialog>
      )}

      {deciding && (
        <Dialog title={deciding.action === 'approve' ? 'Approve hours' : 'Reject hours'} onClose={() => setDeciding(null)}>
          <p className="text-sm text-gray-700">
            {deciding.entry.totalManhours} manhours ({inr(deciding.entry.totalCost)}) on {deciding.entry.projectName},{' '}
            {deciding.entry.date}, entered by {deciding.entry.createdBy || 'unknown'}.
          </p>
          {deciderError && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded p-2">{deciderError}</p>}
          <Field label={deciding.action === 'approve' ? 'Notes (optional)' : 'Reason *'}>
            <textarea rows={3} className={inputCls} value={decisionNotes} onChange={(e) => setDecisionNotes(e.target.value)} />
          </Field>
          <DialogActions
            onCancel={() => setDeciding(null)}
            onConfirm={decide}
            confirm={deciding.action === 'approve' ? 'Approve' : 'Reject'}
            danger={deciding.action === 'reject'}
          />
        </Dialog>
      )}

      {importOpen && (
        <Dialog title="Bulk upload labour entries" onClose={() => setImportOpen(false)}>
          <p className="text-sm text-gray-600">
            Upload a CSV with one row per crew-day. Columns: {laborTemplateRows()[0].join(', ')}. Project can be the
            project code or name. Every row is checked first; nothing is saved unless all rows are valid (max 500).
          </p>
          <button onClick={downloadTemplate} className="text-sm text-blue-600 hover:underline">Download template</button>
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => { setImportFile(e.target.files?.[0] ?? null); setImportError(null); }}
            className="w-full text-sm text-gray-600 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-indigo-50 file:text-indigo-700"
          />
          {importError && (
            <pre className="text-xs text-red-700 bg-red-50 border border-red-200 rounded p-2 whitespace-pre-wrap max-h-48 overflow-y-auto">{importError}</pre>
          )}
          <DialogActions onCancel={() => setImportOpen(false)} onConfirm={runImport} busy={importing} confirm="Import" disabled={!importFile} />
        </Dialog>
      )}
    </div>
  );
}

function Stat({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return (
    <div className="bg-white p-3 rounded-lg border border-gray-200 flex items-center justify-between">
      <div>
        <p className="text-xs text-gray-600">{label}</p>
        <p className="text-xl font-bold text-gray-900">{value}</p>
      </div>
      {icon}
    </div>
  );
}

function IconBtn({ title, onClick, children }: { title: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button title={title} aria-label={title} onClick={onClick} className="p-1.5 rounded hover:bg-gray-100">
      {children}
    </button>
  );
}

function Field({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <label className={`block text-xs font-medium text-gray-600 ${wide ? 'md:col-span-2' : ''}`}>
      <span className="block mb-1">{label}</span>
      {children}
    </label>
  );
}

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-3 z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center px-4 py-3 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="p-1 rounded hover:bg-gray-100"><X className="h-5 w-5" /></button>
        </div>
        <div className="p-4 space-y-3">{children}</div>
      </div>
    </div>
  );
}

function DialogActions({ onCancel, onConfirm, confirm, busy, disabled, danger }: {
  onCancel: () => void; onConfirm: () => void; confirm: string; busy?: boolean; disabled?: boolean; danger?: boolean;
}) {
  return (
    <div className="flex justify-end gap-2 pt-2">
      <button onClick={onCancel} className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
      <button
        onClick={onConfirm}
        disabled={busy || disabled}
        className={`px-4 py-2 text-white rounded-lg disabled:opacity-50 ${danger ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'}`}
      >
        {busy ? 'Working…' : confirm}
      </button>
    </div>
  );
}
