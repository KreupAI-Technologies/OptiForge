'use client';

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useState, useEffect, useCallback } from 'react';
import { CheckCircle, Clock, AlertCircle, Plus, Eye, X } from 'lucide-react';
import { HrComplianceDocsService } from '@/services/hr-compliance-docs.service';
import { HRComplianceService } from '@/services/hr-compliance.service';

interface RemediationPlan {
  id: string;
  finding: string;
  action: string;
  owner: string;
  due: string;
  status: string;
}

type Toast = { message: string; type: 'success' | 'error' };

export default function Page() {
  const [plans, setPlans] = useState<RemediationPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    planTitle: '',
    description: '',
    priority: 'medium',
    responsiblePersonName: '',
    targetCompletionDate: '',
    status: 'in_progress',
  });

  // View modal
  const [viewPlan, setViewPlan] = useState<RemediationPlan | null>(null);

  // Status action state
  const [statusUpdating, setStatusUpdating] = useState<string | null>(null);

  // Toast
  const [toast, setToast] = useState<Toast | null>(null);

  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const rows = await HrComplianceDocsService.getAudits();
      const mapped: RemediationPlan[] = rows.map((row) => {
        const rawRow = row as unknown as Record<string, unknown>;
        const meta = (rawRow.meta || {}) as Record<string, unknown>;
        return {
          id: String(row.id),
          finding: (meta.finding as string) ?? row.title ?? '',
          action: (meta.action as string) ?? '',
          owner: (meta.owner as string) ?? row.auditor ?? '',
          due: (meta.due as string) ?? row.nextAuditDue ?? '',
          status: (meta.status as string) ?? row.status ?? 'in_progress',
        };
      });
      setPlans(mapped);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load remediation plans');
      setPlans([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleSave = async () => {
    try {
      setSaving(true);
      await HRComplianceService.createRemediationPlan({
        planTitle: form.planTitle || undefined,
        description: form.description || undefined,
        priority: form.priority || undefined,
        responsiblePersonName: form.responsiblePersonName || undefined,
        targetCompletionDate: form.targetCompletionDate || undefined,
        status: form.status || undefined,
      });
      setShowAdd(false);
      setForm({ planTitle: '', description: '', priority: 'medium', responsiblePersonName: '', targetCompletionDate: '', status: 'in_progress' });
      await load();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to create remediation plan');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusUpdate = async (plan: RemediationPlan, newStatus: string) => {
    setStatusUpdating(plan.id);
    try {
      await HRComplianceService.updateRemediationPlanStatus(plan.id, newStatus);
      showToast(`Plan status updated to "${newStatus.replace('_', ' ')}"`, 'success');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update status', 'error');
    } finally {
      setStatusUpdating(null);
    }
  };

  const stats = { total: plans.length, completed: plans.filter(p => p.status === 'completed').length };

  return (
    <div className="p-3">
      {/* Toast */}
      {toast && (
        <div className={`fixed top-4 right-4 z-[60] flex items-center gap-2 rounded-lg border px-3 py-2 text-sm shadow-xl ${toast.type === 'success' ? 'border-green-200 bg-green-50 text-green-800' : 'border-red-200 bg-red-50 text-red-800'}`}>
          {toast.type === 'success' ? <CheckCircle className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
          {toast.message}
        </div>
      )}

      <div className="mb-2 flex items-start justify-between">
        <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
          Remediation Plans
        </h1>
        <Button
          onClick={() => setShowAdd(true)}
        >
          <Plus />
          Add Remediation Plan
        </Button>
      </div>
      {loading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading remediation plans…
        </div>
      )}
      {loadError && !loading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}
      <div className="grid grid-cols-2 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-xs font-semibold text-gray-600">Total Plans</p>
          <p className="text-xl font-semibold text-gray-900">{stats.total}</p>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-xs font-semibold text-gray-600">Completed</p>
          <p className="text-xl font-semibold text-gray-900">{stats.completed}</p>
        </div>
      </div>
      <div className="space-y-2">
        {plans.map(p => (
          <div key={p.id} className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center gap-3 mb-2">
              <h3 className="font-semibold text-gray-900 flex-1">{p.finding}</h3>
              <span className={`px-2 py-1 text-xs rounded ${p.status === 'completed' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>{(p.status ?? '').replace('_', ' ').toUpperCase()}</span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-sm mb-2">
              <div><span className="text-gray-600">Action:</span> <span className="font-medium">{p.action}</span></div>
              <div><span className="text-gray-600">Owner:</span> <span className="font-medium">{p.owner}</span></div>
              <div><span className="text-gray-600">Due:</span> <span className="font-medium">{p.due ? dateText(p.due, 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}</span></div>
            </div>
            {/* Per-card actions */}
            <div className="flex items-center gap-2 pt-2 border-t border-gray-100">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewPlan(p)}
              >
                <Eye />
                View
              </Button>
              {p.status !== 'in_progress' && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleStatusUpdate(p, 'in_progress')}
                  disabled={statusUpdating === p.id}
                >
                  <Clock />
                  {statusUpdating === p.id ? 'Updating…' : 'Mark In-Progress'}
                </Button>
              )}
              {p.status !== 'completed' && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleStatusUpdate(p, 'completed')}
                  disabled={statusUpdating === p.id}
                >
                  <CheckCircle />
                  {statusUpdating === p.id ? 'Updating…' : 'Mark Complete'}
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* View Modal */}
      {viewPlan && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg w-full max-w-lg p-3">
            <div className="flex items-start justify-between mb-2">
              <h2 className="text-base font-semibold text-gray-900">Remediation Plan Detail</h2>
              <button onClick={() => setViewPlan(null)} className="p-1 text-gray-400 hover:text-gray-700">
                <X className="h-4 w-4" />
              </button>
            </div>
            <dl className="space-y-2 text-sm">
              <div>
                <dt className="text-xs font-semibold text-gray-500">Finding</dt>
                <dd className="mt-1 font-medium text-gray-900">{viewPlan.finding || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-gray-500">Action</dt>
                <dd className="mt-1 text-gray-700">{viewPlan.action || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-gray-500">Owner</dt>
                <dd className="mt-1 text-gray-700">{viewPlan.owner || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-gray-500">Due Date</dt>
                <dd className="mt-1 text-gray-700">{viewPlan.due ? dateText(viewPlan.due, 'en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '—'}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-gray-500">Status</dt>
                <dd className="mt-1">
                  <span className={`px-2 py-1 text-xs rounded font-medium ${viewPlan.status === 'completed' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                    {(viewPlan.status ?? '').replace('_', ' ').toUpperCase()}
                  </span>
                </dd>
              </div>
            </dl>
            <div className="flex justify-end mt-3">
              <Button variant="outline" onClick={() => setViewPlan(null)}>Close</Button>
            </div>
          </div>
        </div>
      )}

      {/* Add Modal */}
      {showAdd && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto p-3">
            <h2 className="text-base font-semibold text-gray-900 mb-2">Add Remediation Plan</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">Plan Title</label>
                <input value={form.planTitle} onChange={(e) => setForm({ ...form, planTitle: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Priority</label>
                <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Responsible Person</label>
                <input value={form.responsiblePersonName} onChange={(e) => setForm({ ...form, responsiblePersonName: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Target Completion Date</label>
                <input type="date" value={form.targetCompletionDate} onChange={(e) => setForm({ ...form, targetCompletionDate: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                  <option value="in_progress">In Progress</option>
                  <option value="completed">Completed</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-3">
              <Button variant="outline" onClick={() => setShowAdd(false)}>Cancel</Button>
              <Button onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
