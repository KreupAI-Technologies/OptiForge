'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { LogisticsService } from '@/services/logistics.service';
import { toast } from '@/hooks/use-toast';
import RecordAttachments from '@/components/procurement/RecordAttachments';
import {
  Settings,
  Plus,
  Edit2,
  Eye,
  Search,
  Wrench,
  Calendar,
  Clock,
  AlertTriangle,
  CheckCircle,
  DollarSign,
  FileText,
  Trash2,
} from 'lucide-react';

const STATUSES = ['scheduled', 'in_progress', 'completed', 'cancelled'] as const;
type Status = (typeof STATUSES)[number];
const TYPES = ['preventive', 'corrective', 'breakdown', 'inspection'] as const;
const CATEGORIES = ['engine', 'transmission', 'brakes', 'tires', 'electrical', 'body', 'other'];

interface PartLine {
  partName: string;
  partNumber: string;
  quantity: number;
  cost: number;
}

interface MaintenanceJob {
  id: string;
  code: string;
  vehicleId: string;
  vehicleNumber: string;
  vehicleType: string;
  maintenanceType: string;
  category: string;
  description: string;
  scheduledDate: string;
  actualDate: string;
  odometer: number | null;
  serviceCenterName: string;
  serviceCenterContact: string;
  laborCost: number;
  partsCost: number;
  totalCost: number;
  parts: PartLine[];
  warrantyApplicable: boolean;
  nextServiceDue: string;
  nextServiceKm: number | null;
  invoiceNumber: string;
  remarks: string;
  status: Status;
  completedBy: string;
}

interface VehicleOption {
  id: string;
  registrationNumber: string;
  vehicleType: string;
}

const day = (v: unknown): string => (v ? String(v).slice(0, 10) : '');
const num = (v: unknown): number => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};
const optNum = (v: unknown): number | null => (v === null || v === undefined || v === '' ? null : num(v));
const label = (s: string) => s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

function toJob(row: any): MaintenanceJob {
  const vehicle = row.vehicle ?? {};
  const status = String(row.status ?? 'scheduled') as Status;
  return {
    id: String(row.id),
    code: row.maintenanceCode ?? '',
    vehicleId: row.vehicleId ?? '',
    vehicleNumber: vehicle.registrationNumber ?? '',
    vehicleType: vehicle.vehicleType ?? '',
    maintenanceType: row.maintenanceType ?? '',
    category: row.category ?? '',
    description: row.description ?? '',
    scheduledDate: day(row.scheduledDate),
    actualDate: day(row.actualDate),
    odometer: optNum(row.odometerReading),
    serviceCenterName: row.serviceCenterName ?? '',
    serviceCenterContact: row.serviceCenterContact ?? '',
    laborCost: num(row.laborCost),
    partsCost: num(row.partsCost),
    totalCost: num(row.totalCost),
    parts: (Array.isArray(row.partsReplaced) ? row.partsReplaced : []).map((p: any) => ({
      partName: p?.partName ?? '',
      partNumber: p?.partNumber ?? '',
      quantity: num(p?.quantity),
      cost: num(p?.cost),
    })),
    warrantyApplicable: Boolean(row.warrantyApplicable),
    nextServiceDue: day(row.nextServiceDue),
    nextServiceKm: optNum(row.nextServiceKm),
    invoiceNumber: row.invoiceNumber ?? '',
    remarks: row.remarks ?? '',
    status: (STATUSES as readonly string[]).includes(status) ? status : 'scheduled',
    completedBy: row.completedBy ?? '',
  };
}

/** Scheduled work whose date has passed. */
const isOverdue = (j: MaintenanceJob, today: string) => j.status === 'scheduled' && !!j.scheduledDate && j.scheduledDate < today;

const emptyForm = {
  vehicleId: '',
  maintenanceType: 'preventive',
  category: '',
  description: '',
  scheduledDate: '',
  odometerReading: '',
  serviceCenterName: '',
  serviceCenterContact: '',
  laborCost: '',
  partsCost: '',
  parts: [] as PartLine[],
  warrantyApplicable: false,
  nextServiceDue: '',
  nextServiceKm: '',
  invoiceNumber: '',
  remarks: '',
  status: 'scheduled' as Status,
};

const STATUS_STYLE: Record<Status | 'overdue', string> = {
  scheduled: 'text-blue-600 bg-blue-50 border-blue-200',
  in_progress: 'text-purple-600 bg-purple-50 border-purple-200',
  completed: 'text-green-600 bg-green-50 border-green-200',
  cancelled: 'text-gray-600 bg-gray-50 border-gray-200',
  overdue: 'text-red-600 bg-red-50 border-red-200',
};

const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent';

export default function FleetMaintenancePage() {
  const [jobs, setJobs] = useState<MaintenanceJob[]>([]);
  const [vehicles, setVehicles] = useState<VehicleOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedType, setSelectedType] = useState('all');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<MaintenanceJob | null>(null);
  const [formData, setFormData] = useState(emptyForm);
  const [isSaving, setIsSaving] = useState(false);
  const [viewing, setViewing] = useState<MaintenanceJob | null>(null);
  const [docsFor, setDocsFor] = useState<MaintenanceJob | null>(null);

  const today = new Date().toISOString().slice(0, 10);

  const loadJobs = useCallback(async () => {
    setLoadError(null);
    try {
      const rows = await LogisticsService.getVehicleMaintenance();
      setJobs((rows || []).map(toJob));
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Failed to load maintenance jobs');
      setJobs([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadJobs();
    LogisticsService.getVehicles()
      .then((rows) =>
        setVehicles(
          (rows || []).map((v: any) => ({
            id: String(v.id),
            registrationNumber: v.registrationNumber ?? '',
            vehicleType: v.vehicleType ?? '',
          })),
        ),
      )
      .catch(() => setVehicles([]));
  }, [loadJobs]);

  const openNew = () => {
    setEditing(null);
    setFormData({ ...emptyForm, scheduledDate: today });
    setFormOpen(true);
  };

  const openEdit = (job: MaintenanceJob) => {
    setEditing(job);
    setFormData({
      vehicleId: job.vehicleId,
      maintenanceType: job.maintenanceType || 'preventive',
      category: job.category,
      description: job.description,
      scheduledDate: job.scheduledDate,
      odometerReading: job.odometer === null ? '' : String(job.odometer),
      serviceCenterName: job.serviceCenterName,
      serviceCenterContact: job.serviceCenterContact,
      laborCost: job.laborCost ? String(job.laborCost) : '',
      partsCost: (job.parts ?? []).length ? '' : job.partsCost ? String(job.partsCost) : '',
      parts: job.parts,
      warrantyApplicable: job.warrantyApplicable,
      nextServiceDue: job.nextServiceDue,
      nextServiceKm: job.nextServiceKm === null ? '' : String(job.nextServiceKm),
      invoiceNumber: job.invoiceNumber,
      remarks: job.remarks,
      status: job.status,
    });
    setFormOpen(true);
  };

  const partsFromLines = (formData.parts ?? []).reduce((s, p) => s + num(p.quantity) * num(p.cost), 0);
  const formTotal = num(formData.laborCost) + ((formData.parts ?? []).length ? partsFromLines : num(formData.partsCost));

  const submit = async () => {
    if (!formData.vehicleId) {
      toast({ title: 'Choose a vehicle', variant: 'destructive' });
      return;
    }
    if (!formData.description.trim()) {
      toast({ title: 'Describe the work', variant: 'destructive' });
      return;
    }
    const payload: Record<string, unknown> = {
      vehicleId: formData.vehicleId,
      maintenanceType: formData.maintenanceType,
      category: formData.category || null,
      description: (formData.description ?? '').trim(),
      scheduledDate: formData.scheduledDate || null,
      odometerReading: formData.odometerReading === '' ? null : Number(formData.odometerReading),
      serviceCenterName: formData.serviceCenterName || null,
      serviceCenterContact: formData.serviceCenterContact || null,
      laborCost: formData.laborCost === '' ? 0 : Number(formData.laborCost),
      partsCost: formData.partsCost === '' ? 0 : Number(formData.partsCost),
      partsReplaced: (formData.parts ?? []).filter((p) => (p.partName ?? '').trim()),
      warrantyApplicable: formData.warrantyApplicable,
      nextServiceDue: formData.nextServiceDue || null,
      nextServiceKm: formData.nextServiceKm === '' ? null : Number(formData.nextServiceKm),
      invoiceNumber: formData.invoiceNumber || null,
      remarks: formData.remarks || null,
      status: formData.status,
    };
    setIsSaving(true);
    try {
      if (editing) {
        await LogisticsService.updateVehicleMaintenance(editing.id, payload);
        toast({ title: 'Maintenance updated', description: `${editing.code} was saved.`, variant: 'success' });
      } else {
        const created = await LogisticsService.createVehicleMaintenance(payload);
        toast({ title: 'Maintenance scheduled', description: `${created?.maintenanceCode ?? 'Job'} was created.`, variant: 'success' });
      }
      setFormOpen(false);
      setEditing(null);
      await loadJobs();
    } catch (error) {
      toast({ title: 'Could not save', description: error instanceof Error ? error.message : 'Please try again.', variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  };

  const setPart = (idx: number, patch: Partial<PartLine>) =>
    setFormData((f) => ({ ...f, parts: (f.parts ?? []).map((p, i) => (i === idx ? { ...p, ...patch } : p)) }));

  const stats = useMemo(
    () => ({
      total: jobs.length,
      scheduled: jobs.filter((j) => j.status === 'scheduled').length,
      inProgress: jobs.filter((j) => j.status === 'in_progress').length,
      overdue: jobs.filter((j) => isOverdue(j, today)).length,
      completedCost: jobs.filter((j) => j.status === 'completed').reduce((s, j) => s + (Number(j.totalCost) || 0), 0),
      completed: jobs.filter((j) => j.status === 'completed').length,
    }),
    [jobs, today],
  );

  const filtered = jobs.filter((j) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      !q ||
      (j.code ?? '').toLowerCase().includes(q) ||
      (j.vehicleNumber ?? '').toLowerCase().includes(q) ||
      (j.description ?? '').toLowerCase().includes(q) ||
      (j.serviceCenterName ?? '').toLowerCase().includes(q);
    const matchesStatus =
      selectedStatus === 'all' || (selectedStatus === 'overdue' ? isOverdue(j, today) : j.status === selectedStatus);
    const matchesType = selectedType === 'all' || j.maintenanceType === selectedType;
    return matchesSearch && matchesStatus && matchesType;
  });

  const historyFor = (job: MaintenanceJob) =>
    jobs
      .filter((m) => m.vehicleId === job.vehicleId && m.id !== job.id)
      .sort((a, b) => (b.actualDate || b.scheduledDate).localeCompare(a.actualDate || a.scheduledDate));

  return (
    <div className="p-6 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Settings className="w-7 h-7 text-orange-600" />
            Fleet Maintenance
          </h1>
          <p className="text-gray-600 mt-1">Service and repair jobs for the company's vehicles</p>
        </div>
        <button
          onClick={openNew}
          className="flex items-center space-x-2 px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700"
        >
          <Plus className="w-4 h-4" />
          <span>Schedule Maintenance</span>
        </button>
      </div>

      {loadError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{loadError}</div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
        {[
          { title: 'Total Jobs', value: stats.total, icon: Wrench, color: 'text-gray-700' },
          { title: 'Scheduled', value: stats.scheduled, icon: Calendar, color: 'text-blue-600' },
          { title: 'In Progress', value: stats.inProgress, icon: Clock, color: 'text-purple-600' },
          { title: 'Overdue', value: stats.overdue, icon: AlertTriangle, color: 'text-red-600' },
          { title: 'Completed Cost', value: `₹${(stats.completedCost ?? 0).toLocaleString('en-IN')}`, icon: DollarSign, color: 'text-green-600' },
        ].map((s) => (
          <div key={s.title} className="bg-white rounded-lg shadow p-3 flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">{s.title}</p>
              <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
            </div>
            <s.icon className={`w-7 h-7 ${s.color}`} />
          </div>
        ))}
      </div>

      <div className="bg-white rounded-lg shadow p-3 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search by number, vehicle, description or service centre..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className={`${input} pl-9`}
          />
        </div>
        <select value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg">
          <option value="all">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>{label(s)}</option>
          ))}
          <option value="overdue">Overdue</option>
        </select>
        <select value={selectedType} onChange={(e) => setSelectedType(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg">
          <option value="all">All types</option>
          {TYPES.map((t) => (
            <option key={t} value={t}>{label(t)}</option>
          ))}
        </select>
      </div>

      <div className="bg-white rounded-lg shadow overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-xs uppercase text-gray-500">
            <tr>
              <th className="px-3 py-2 text-left">Job</th>
              <th className="px-3 py-2 text-left">Vehicle</th>
              <th className="px-3 py-2 text-left">Type</th>
              <th className="px-3 py-2 text-left">Scheduled</th>
              <th className="px-3 py-2 text-left">Service centre</th>
              <th className="px-3 py-2 text-right">Cost</th>
              <th className="px-3 py-2 text-left">Status</th>
              <th className="px-3 py-2 text-left">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading && (
              <tr>
                <td colSpan={8} className="px-3 py-6 text-center text-gray-500">Loading maintenance jobs…</td>
              </tr>
            )}
            {!loading && filtered.length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-6 text-center text-gray-500">
                  {jobs.length === 0 ? 'No maintenance jobs yet.' : 'No jobs match the filters.'}
                </td>
              </tr>
            )}
            {filtered.map((job) => {
              const overdue = isOverdue(job, today);
              const final = job.status === 'completed' || job.status === 'cancelled';
              return (
                <tr key={job.id} className="hover:bg-gray-50">
                  <td className="px-3 py-2">
                    <div className="font-medium text-gray-900">{job.code}</div>
                    <div className="text-xs text-gray-500 max-w-xs truncate">{job.description}</div>
                  </td>
                  <td className="px-3 py-2">
                    <div className="text-gray-900">{job.vehicleNumber || '—'}</div>
                    <div className="text-xs text-gray-500">{job.vehicleType}</div>
                  </td>
                  <td className="px-3 py-2">
                    {label(job.maintenanceType)}
                    {job.category && <div className="text-xs text-gray-500">{label(job.category)}</div>}
                  </td>
                  <td className="px-3 py-2">{job.scheduledDate || '—'}</td>
                  <td className="px-3 py-2">{job.serviceCenterName || '—'}</td>
                  <td className="px-3 py-2 text-right">₹{(job.totalCost ?? 0).toLocaleString('en-IN')}</td>
                  <td className="px-3 py-2">
                    <span className={`px-2 py-1 text-xs font-medium rounded border ${STATUS_STYLE[overdue ? 'overdue' : job.status]}`}>
                      {overdue ? 'Overdue' : label(job.status)}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <button onClick={() => setViewing(job)} className="inline-flex items-center gap-1 px-2 py-1 border border-gray-300 rounded hover:bg-gray-50">
                        <Eye className="w-4 h-4 text-gray-600" /> View
                      </button>
                      {!final && (
                        <button onClick={() => openEdit(job)} className="inline-flex items-center gap-1 px-2 py-1 border border-gray-300 rounded hover:bg-gray-50">
                          <Edit2 className="w-4 h-4 text-gray-600" /> Edit
                        </button>
                      )}
                      <button onClick={() => setDocsFor(job)} className="inline-flex items-center gap-1 px-2 py-1 border border-gray-300 rounded hover:bg-gray-50">
                        <FileText className="w-4 h-4 text-gray-600" /> Documents
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="px-5 py-3 border-b border-gray-200 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-900">
                {editing ? `Edit ${editing.code}` : 'Schedule Maintenance'}
              </h2>
              <button onClick={() => setFormOpen(false)} className="text-gray-400 hover:text-gray-600 text-xl leading-none">×</button>
            </div>
            <div className="p-5 space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="block font-medium text-gray-700 mb-1">Vehicle *</span>
                  <select value={formData.vehicleId} onChange={(e) => setFormData({ ...formData, vehicleId: e.target.value })} className={input}>
                    <option value="">Choose a vehicle</option>
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.registrationNumber}{v.vehicleType ? ` (${v.vehicleType})` : ''}
                      </option>
                    ))}
                  </select>
                  {vehicles.length === 0 && <span className="text-xs text-gray-500">Add vehicles under Logistics, Fleet first.</span>}
                </label>
                <label className="block">
                  <span className="block font-medium text-gray-700 mb-1">Status</span>
                  <select value={formData.status} onChange={(e) => setFormData({ ...formData, status: e.target.value as Status })} className={input}>
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>{label(s)}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="block font-medium text-gray-700 mb-1">Type</span>
                  <select value={formData.maintenanceType} onChange={(e) => setFormData({ ...formData, maintenanceType: e.target.value })} className={input}>
                    {TYPES.map((t) => (
                      <option key={t} value={t}>{label(t)}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="block font-medium text-gray-700 mb-1">Category</span>
                  <select value={formData.category} onChange={(e) => setFormData({ ...formData, category: e.target.value })} className={input}>
                    <option value="">—</option>
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{label(c)}</option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="block">
                <span className="block font-medium text-gray-700 mb-1">Work description *</span>
                <textarea rows={2} value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} className={input} />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="block font-medium text-gray-700 mb-1">Scheduled date</span>
                  <input type="date" value={formData.scheduledDate} onChange={(e) => setFormData({ ...formData, scheduledDate: e.target.value })} className={input} />
                </label>
                <label className="block">
                  <span className="block font-medium text-gray-700 mb-1">Odometer (km)</span>
                  <input type="number" min={0} value={formData.odometerReading} onChange={(e) => setFormData({ ...formData, odometerReading: e.target.value })} className={input} />
                </label>
                <label className="block">
                  <span className="block font-medium text-gray-700 mb-1">Service centre</span>
                  <input value={formData.serviceCenterName} onChange={(e) => setFormData({ ...formData, serviceCenterName: e.target.value })} className={input} />
                </label>
                <label className="block">
                  <span className="block font-medium text-gray-700 mb-1">Service centre contact</span>
                  <input value={formData.serviceCenterContact} onChange={(e) => setFormData({ ...formData, serviceCenterContact: e.target.value })} className={input} />
                </label>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-medium text-gray-700">Parts</span>
                  <button
                    type="button"
                    onClick={() => setFormData((f) => ({ ...f, parts: [...f.parts, { partName: '', partNumber: '', quantity: 1, cost: 0 }] }))}
                    className="text-orange-600 hover:underline"
                  >
                    + Add part
                  </button>
                </div>
                {(formData.parts ?? []).map((p, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 mb-1">
                    <input placeholder="Part" value={p.partName} onChange={(e) => setPart(idx, { partName: e.target.value })} className={`${input} col-span-4`} />
                    <input placeholder="Part no." value={p.partNumber} onChange={(e) => setPart(idx, { partNumber: e.target.value })} className={`${input} col-span-3`} />
                    <input type="number" min={0} placeholder="Qty" value={p.quantity} onChange={(e) => setPart(idx, { quantity: Number(e.target.value) })} className={`${input} col-span-2`} />
                    <input type="number" min={0} placeholder="Unit cost" value={p.cost} onChange={(e) => setPart(idx, { cost: Number(e.target.value) })} className={`${input} col-span-2`} />
                    <button
                      type="button"
                      onClick={() => setFormData((f) => ({ ...f, parts: (f.parts ?? []).filter((_, i) => i !== idx) }))}
                      className="col-span-1 text-gray-400 hover:text-red-600"
                      aria-label="Remove part"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-3">
                <label className="block">
                  <span className="block font-medium text-gray-700 mb-1">Labour cost (₹)</span>
                  <input type="number" min={0} value={formData.laborCost} onChange={(e) => setFormData({ ...formData, laborCost: e.target.value })} className={input} />
                </label>
                <label className="block">
                  <span className="block font-medium text-gray-700 mb-1">Parts cost (₹)</span>
                  {(formData.parts ?? []).length ? (
                    <div className="px-3 py-2 text-gray-700">{partsFromLines.toLocaleString('en-IN')} (from parts)</div>
                  ) : (
                    <input type="number" min={0} value={formData.partsCost} onChange={(e) => setFormData({ ...formData, partsCost: e.target.value })} className={input} />
                  )}
                </label>
                <div>
                  <span className="block font-medium text-gray-700 mb-1">Total</span>
                  <div className="px-3 py-2 font-semibold">₹{formTotal.toLocaleString('en-IN')}</div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <label className="block">
                  <span className="block font-medium text-gray-700 mb-1">Next service due</span>
                  <input type="date" value={formData.nextServiceDue} onChange={(e) => setFormData({ ...formData, nextServiceDue: e.target.value })} className={input} />
                </label>
                <label className="block">
                  <span className="block font-medium text-gray-700 mb-1">Next service at (km)</span>
                  <input type="number" min={0} value={formData.nextServiceKm} onChange={(e) => setFormData({ ...formData, nextServiceKm: e.target.value })} className={input} />
                </label>
                <label className="block">
                  <span className="block font-medium text-gray-700 mb-1">Invoice number</span>
                  <input value={formData.invoiceNumber} onChange={(e) => setFormData({ ...formData, invoiceNumber: e.target.value })} className={input} />
                </label>
              </div>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={formData.warrantyApplicable} onChange={(e) => setFormData({ ...formData, warrantyApplicable: e.target.checked })} />
                <span className="text-gray-700">Covered by warranty</span>
              </label>
              <label className="block">
                <span className="block font-medium text-gray-700 mb-1">Remarks</span>
                <textarea rows={2} value={formData.remarks} onChange={(e) => setFormData({ ...formData, remarks: e.target.value })} className={input} />
              </label>
            </div>
            <div className="px-5 py-3 border-t border-gray-200 flex justify-end gap-2">
              <button onClick={() => setFormOpen(false)} className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
              <button
                onClick={submit}
                disabled={isSaving}
                className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSaving ? 'Saving...' : editing ? 'Save' : 'Schedule'}
              </button>
            </div>
          </div>
        </div>
      )}

      {viewing && (() => {
        const history = historyFor(viewing);
        const rows: [string, string][] = [
          ['Vehicle', `${viewing.vehicleNumber}${viewing.vehicleType ? ` (${viewing.vehicleType})` : ''}`],
          ['Type', `${label(viewing.maintenanceType)}${viewing.category ? `, ${label(viewing.category)}` : ''}`],
          ['Status', isOverdue(viewing, today) ? 'Overdue' : label(viewing.status)],
          ['Scheduled', viewing.scheduledDate || '—'],
          ['Serviced on', viewing.actualDate || '—'],
          ['Odometer', viewing.odometer === null ? '—' : `${(viewing.odometer ?? 0).toLocaleString('en-IN')} km`],
          ['Service centre', [viewing.serviceCenterName, viewing.serviceCenterContact].filter(Boolean).join(', ') || '—'],
          ['Cost', `Labour ₹${(viewing.laborCost ?? 0).toLocaleString('en-IN')}, parts ₹${(viewing.partsCost ?? 0).toLocaleString('en-IN')}, total ₹${(viewing.totalCost ?? 0).toLocaleString('en-IN')}`],
          ['Warranty', viewing.warrantyApplicable ? 'Covered' : 'Not covered'],
          ['Next service', [viewing.nextServiceDue, viewing.nextServiceKm === null ? '' : `${(viewing.nextServiceKm ?? 0).toLocaleString('en-IN')} km`].filter(Boolean).join(' or ') || '—'],
          ['Invoice', viewing.invoiceNumber || '—'],
          ['Completed by', viewing.completedBy || '—'],
        ];
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setViewing(null)}>
            <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
              <div className="px-5 py-3 border-b border-gray-200 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-gray-900">Maintenance {viewing.code}</h2>
                <button onClick={() => setViewing(null)} className="text-gray-400 hover:text-gray-600 text-xl leading-none">×</button>
              </div>
              <div className="p-5 space-y-4 text-sm">
                <p className="text-gray-700">{viewing.description}</p>
                <dl className="grid grid-cols-3 gap-x-3 gap-y-1.5">
                  {rows.map(([k, v]) => (
                    <React.Fragment key={k}>
                      <dt className="text-gray-500">{k}</dt>
                      <dd className="col-span-2 text-gray-900">{v}</dd>
                    </React.Fragment>
                  ))}
                </dl>
                <div>
                  <h3 className="font-semibold text-gray-900 mb-1">Parts ({(viewing.parts ?? []).length})</h3>
                  {(viewing.parts ?? []).length === 0 ? (
                    <p className="text-gray-500">No parts recorded.</p>
                  ) : (
                    <ul className="space-y-1">
                      {(viewing.parts ?? []).map((p, i) => (
                        <li key={i}>
                          {p.partName}{p.partNumber ? ` (${p.partNumber})` : ''}: {p.quantity} × ₹{(p.cost ?? 0).toLocaleString('en-IN')}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                {viewing.remarks && (
                  <div>
                    <h3 className="font-semibold text-gray-900 mb-1">Remarks</h3>
                    <p className="text-gray-700 whitespace-pre-wrap">{viewing.remarks}</p>
                  </div>
                )}
                <div>
                  <h3 className="font-semibold text-gray-900 mb-1">Other jobs on this vehicle ({history.length})</h3>
                  {history.length === 0 ? (
                    <p className="text-gray-500">No other maintenance recorded for this vehicle.</p>
                  ) : (
                    <ul className="space-y-1">
                      {history.slice(0, 5).map((m) => (
                        <li key={m.id}>
                          {m.actualDate || m.scheduledDate || '—'}: {m.code}, {label(m.maintenanceType)}, ₹{(m.totalCost ?? 0).toLocaleString('en-IN')} ({label(m.status)})
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {docsFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setDocsFor(null)}>
          <div className="bg-white rounded-lg shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-3 border-b border-gray-200 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-900">Documents, {docsFor.code}</h2>
              <button onClick={() => setDocsFor(null)} className="text-gray-400 hover:text-gray-600 text-xl leading-none">×</button>
            </div>
            <div className="p-5">
              <RecordAttachments
                entityType="vehicle-maintenance"
                entityId={docsFor.id}
                hint="Invoices, service reports, warranty and compliance certificates, photos"
              />
            </div>
          </div>
        </div>
      )}

      {stats.completed > 0 && (
        <p className="text-xs text-gray-500 flex items-center gap-1">
          <CheckCircle className="w-3 h-3" /> {stats.completed} completed job(s) cost ₹{(stats.completedCost ?? 0).toLocaleString('en-IN')} in total.
        </p>
      )}
    </div>
  );
}
