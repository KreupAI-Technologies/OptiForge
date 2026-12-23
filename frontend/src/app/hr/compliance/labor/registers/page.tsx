'use client';

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useState, useEffect, useCallback } from 'react';
import { BookOpen, Download, FileText, Users, Calendar, CheckCircle, Plus } from 'lucide-react';
import { HrComplianceDocsService, ComplianceRegister } from '@/services/hr-compliance-docs.service';
import { neutralizeCsvFormulas } from '@/lib/csv';

interface StatutoryRegister {
  id: string;
  registerName: string;
  act: string;
  formNumber: string;
  applicability: string;
  frequency: 'daily' | 'monthly' | 'ongoing';
  responsibility: string;
  lastUpdated: string;
  status: 'up_to_date' | 'needs_update' | 'overdue';
  totalEntries: number;
  format: 'physical' | 'electronic' | 'both';
  retentionPeriod: string;
}

export default function Page() {
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedFormat, setSelectedFormat] = useState('all');
  const [items, setItems] = useState<StatutoryRegister[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    registerName: '',
    act: '',
    formNumber: '',
    applicability: '',
    frequency: 'monthly',
    responsibility: '',
    format: 'both',
    retentionPeriod: '',
    status: 'up_to_date',
  });

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const rows = await HrComplianceDocsService.getRegisters('register');
      const mapped: StatutoryRegister[] = rows.map((r: ComplianceRegister) => ({
        id: r.id,
        registerName: r.registerName || '',
        act: r.act || '',
        formNumber: r.formNumber || '',
        applicability: r.applicability || '',
        frequency: (r.frequency as StatutoryRegister['frequency']) || 'monthly',
        responsibility: r.responsibility || '',
        lastUpdated: r.lastUpdated || '',
        status: (r.status as StatutoryRegister['status']) || 'up_to_date',
        totalEntries: r.totalEntries || 0,
        format: (r.format as StatutoryRegister['format']) || 'both',
        retentionPeriod: r.retentionPeriod || '',
      }));
      setItems(mapped);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load registers');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleSave = async () => {
    try {
      setSaving(true);
      await HrComplianceDocsService.createRegister({
        entryType: 'register',
        registerName: form.registerName || undefined,
        act: form.act || undefined,
        formNumber: form.formNumber || undefined,
        applicability: form.applicability || undefined,
        frequency: form.frequency || undefined,
        responsibility: form.responsibility || undefined,
        format: form.format || undefined,
        retentionPeriod: form.retentionPeriod || undefined,
        status: form.status || undefined,
      });
      setShowAdd(false);
      setForm({ registerName: '', act: '', formNumber: '', applicability: '', frequency: 'monthly', responsibility: '', format: 'both', retentionPeriod: '', status: 'up_to_date' });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create register');
    } finally {
      setSaving(false);
    }
  };

  const sourceRegisters = items;
  const [detailRegister, setDetailRegister] = useState<StatutoryRegister | null>(null);

  const handleExport = (register: StatutoryRegister) => {
    const headers = ['Register Name', 'Act', 'Form Number', 'Applicability', 'Frequency', 'Responsibility', 'Format', 'Status', 'Total Entries', 'Retention Period', 'Last Updated'];
    const row = [
      register.registerName,
      register.act,
      register.formNumber,
      register.applicability,
      register.frequency,
      register.responsibility,
      register.format,
      register.status,
      String(register.totalEntries),
      register.retentionPeriod,
      register.lastUpdated,
    ];
    const escape = (v: string) => `"${(v ?? '').replace(/"/g, '""')}"`;
    const csv = [headers.map(escape).join(','), row.map(escape).join(',')].join('\n');
    const blob = new Blob([neutralizeCsvFormulas(csv)], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `register-${register.registerName || register.id}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const filteredRegisters = sourceRegisters.filter(register => {
    const matchesStatus = selectedStatus === 'all' || register.status === selectedStatus;
    const matchesFormat = selectedFormat === 'all' || register.format === selectedFormat;
    return matchesStatus && matchesFormat;
  });

  const stats = {
    total: sourceRegisters.length,
    upToDate: sourceRegisters.filter(r => r.status === 'up_to_date').length,
    needsUpdate: sourceRegisters.filter(r => r.status === 'needs_update').length,
    overdue: sourceRegisters.filter(r => r.status === 'overdue').length
  };

  const statusColors = {
    up_to_date: 'bg-green-100 text-green-700 border-green-300',
    needs_update: 'bg-yellow-100 text-yellow-700 border-yellow-300',
    overdue: 'bg-red-100 text-red-700 border-red-300'
  };

  const formatBadgeColors = {
    physical: 'bg-blue-100 text-blue-700',
    electronic: 'bg-purple-100 text-purple-700',
    both: 'bg-teal-100 text-teal-700'
  };

  return (
    <div className="p-3">
      <div className="mb-2 flex items-start justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
            Statutory Labor Registers
          </h1>
          <p className="text-sm text-gray-600 mt-1">Maintain mandatory registers as per Indian labor laws</p>
        </div>
        <Button
          variant="destructive"
          onClick={() => setShowAdd(true)}
        >
          <Plus />
          Add Register
        </Button>
      </div>

      {loading && (
        <div className="mb-2 text-sm text-gray-500">Loading registers…</div>
      )}
      {error && (
        <div className="mb-2 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          {error} — showing sample data.
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Total Registers</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.total}</p>
            </div>
            <BookOpen className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Up to Date</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.upToDate}</p>
            </div>
            <CheckCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Needs Update</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.needsUpdate}</p>
            </div>
            <Calendar className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Overdue</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.overdue}</p>
            </div>
            <FileText className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Filter by Status</label>
            <select value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="all">All Statuses</option>
              <option value="up_to_date">Up to Date</option>
              <option value="needs_update">Needs Update</option>
              <option value="overdue">Overdue</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Filter by Format</label>
            <select value={selectedFormat} onChange={(e) => setSelectedFormat(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="all">All Formats</option>
              <option value="physical">Physical</option>
              <option value="electronic">Electronic</option>
              <option value="both">Both</option>
            </select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
        {filteredRegisters.map((register) => (
          <div key={register.id} className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-start justify-between mb-2">
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-2">
                  <h3 className="text-sm font-semibold text-gray-900">{register.registerName}</h3>
                  <span className={`px-1.5 py-0.5 text-xs font-semibold rounded border-2 ${statusColors[register.status]}`}>
                    {(register.status ?? '').replace('_', ' ').toUpperCase()}
                  </span>
                </div>
                <p className="text-sm text-gray-700 font-medium mb-1">{register.act}</p>
                <p className="text-xs text-gray-600">{register.formNumber}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 mb-2">
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-xs text-gray-600 font-medium mb-1">Frequency</p>
                <p className="text-sm font-semibold text-gray-900 capitalize">{register.frequency}</p>
              </div>
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-xs text-gray-600 font-medium mb-1">Format</p>
                <span className={`inline-block px-2 py-1 text-xs font-semibold rounded ${formatBadgeColors[register.format]}`}>
                  {register.format === 'both' ? 'Both' : (register.format ?? '').charAt(0).toUpperCase() + (register.format ?? '').slice(1)}
                </span>
              </div>
            </div>

            <div className="space-y-2 mb-2 text-sm">
              <div className="flex items-start gap-2">
                <Users className="h-4 w-4 text-gray-400 mt-0.5" />
                <div>
                  <span className="text-gray-600">Responsibility:</span>
                  <span className="font-semibold text-gray-900 ml-1">{register.responsibility}</span>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <FileText className="h-4 w-4 text-gray-400 mt-0.5" />
                <div>
                  <span className="text-gray-600">Total Entries:</span>
                  <span className="font-semibold text-gray-900 ml-1">{(register.totalEntries ?? 0).toLocaleString('en-IN')}</span>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Calendar className="h-4 w-4 text-gray-400 mt-0.5" />
                <div>
                  <span className="text-gray-600">Last Updated:</span>
                  <span className="font-semibold text-gray-900 ml-1">
                    {dateText(register.lastUpdated, 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mb-2">
              <p className="text-xs text-blue-600 font-medium mb-1">Applicability</p>
              <p className="text-sm text-blue-900">{register.applicability}</p>
            </div>

            <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 mb-2">
              <p className="text-xs text-gray-600 font-medium mb-1">Retention Period</p>
              <p className="text-sm text-gray-900 font-semibold">{register.retentionPeriod}</p>
            </div>

            <div className="flex gap-2">
              <Button onClick={() => setDetailRegister(register)} className="flex-1">
                <FileText />
                View Register
              </Button>
              <Button
                variant="outline"
                onClick={() => handleExport(register)}
              >
                <Download />
                Export
              </Button>
            </div>
          </div>
        ))}
      </div>

      {detailRegister && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg w-full max-w-lg max-h-[90vh] overflow-y-auto p-3">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-base font-semibold text-gray-900">Register Details — {detailRegister.registerName}</h2>
              <button onClick={() => setDetailRegister(null)} className="text-gray-500 hover:text-gray-700 text-xl font-semibold">&times;</button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm mb-2">
              <div><span className="text-gray-500">Act:</span> <span className="font-medium text-gray-900">{detailRegister.act}</span></div>
              <div><span className="text-gray-500">Form Number:</span> <span className="font-medium text-gray-900">{detailRegister.formNumber}</span></div>
              <div><span className="text-gray-500">Frequency:</span> <span className="font-medium text-gray-900">{detailRegister.frequency}</span></div>
              <div><span className="text-gray-500">Responsibility:</span> <span className="font-medium text-gray-900">{detailRegister.responsibility}</span></div>
              <div><span className="text-gray-500">Last Updated:</span> <span className="font-medium text-gray-900">{detailRegister.lastUpdated}</span></div>
              <div><span className="text-gray-500">Status:</span> <span className="font-medium text-gray-900">{detailRegister.status}</span></div>
              <div><span className="text-gray-500">Total Entries:</span> <span className="font-medium text-gray-900">{detailRegister.totalEntries}</span></div>
              <div><span className="text-gray-500">Format:</span> <span className="font-medium text-gray-900">{detailRegister.format}</span></div>
              <div><span className="text-gray-500">Retention Period:</span> <span className="font-medium text-gray-900">{detailRegister.retentionPeriod}</span></div>
            </div>
            <div className="bg-blue-50 rounded-lg p-3 border border-blue-200 mb-2">
              <p className="text-xs text-blue-600 font-medium mb-1">Applicability</p>
              <p className="text-sm text-blue-900">{detailRegister.applicability}</p>
            </div>
            <div className="flex justify-end mt-3">
              <Button variant="outline" onClick={() => setDetailRegister(null)}>Close</Button>
            </div>
          </div>
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto p-3">
            <h2 className="text-base font-semibold text-gray-900 mb-2">Add Register</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Register Name</label>
                <input value={form.registerName} onChange={(e) => setForm({ ...form, registerName: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Act</label>
                <input value={form.act} onChange={(e) => setForm({ ...form, act: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Form Number</label>
                <input value={form.formNumber} onChange={(e) => setForm({ ...form, formNumber: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Applicability</label>
                <input value={form.applicability} onChange={(e) => setForm({ ...form, applicability: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Frequency</label>
                <select value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                  <option value="daily">Daily</option>
                  <option value="monthly">Monthly</option>
                  <option value="ongoing">Ongoing</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Responsibility</label>
                <input value={form.responsibility} onChange={(e) => setForm({ ...form, responsibility: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Format</label>
                <select value={form.format} onChange={(e) => setForm({ ...form, format: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                  <option value="physical">Physical</option>
                  <option value="electronic">Electronic</option>
                  <option value="both">Both</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Retention Period</label>
                <input value={form.retentionPeriod} onChange={(e) => setForm({ ...form, retentionPeriod: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                  <option value="up_to_date">Up to Date</option>
                  <option value="needs_update">Needs Update</option>
                  <option value="overdue">Overdue</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-3">
              <Button variant="outline" onClick={() => setShowAdd(false)}>Cancel</Button>
              <Button variant="destructive" onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
