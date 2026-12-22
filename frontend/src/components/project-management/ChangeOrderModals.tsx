'use client';

import { dateTimeText, percentText } from '@/lib/date-text';
import { useCallback, useEffect, useState } from 'react';
import {
  changeOrdersService,
  ChangeOrderAttachment,
  ChangeOrderRecord,
  ChangeOrderInput,
  ProjectOption,
} from '@/services/project-change-orders.service';
import {
  FileEdit,
  Plus,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Clock,
  DollarSign,
  Calendar,
  FileText,
  Download,
  Upload,
  History,
  Users,
  TrendingUp,
  BarChart3,
  Settings,
} from 'lucide-react';

// ============================================================
// INTERFACES
// ============================================================

type ChangeOrder = ChangeOrderRecord;

// ============================================================
// Shared: run an async action with busy/error state
// ============================================================

function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message || 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run, setError };
}

function ErrorLine({ error }: { error: string | null }) {
  return error ? <p className="text-sm text-red-600">{error}</p> : null;
}

// ============================================================
// MODAL 1: CREATE CHANGE ORDER MODAL (Blue Gradient)
// ============================================================

interface CreateChangeOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (data: ChangeOrderInput) => Promise<void>;
}

export function CreateChangeOrderModal({ isOpen, onClose, onCreate }: CreateChangeOrderModalProps) {
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [projectId, setProjectId] = useState('');
  const [changeType, setChangeType] = useState('Scope Change');
  const [priority, setPriority] = useState('Medium');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [reason, setReason] = useState('');
  const [impactOnCost, setImpactOnCost] = useState('');
  const [impactOnSchedule, setImpactOnSchedule] = useState('');
  const [requestedByRole, setRequestedByRole] = useState('Project Manager');
  const { busy, error, run, setError } = useAction();

  useEffect(() => {
    if (!isOpen) return;
    changeOrdersService.projects().then(setProjects).catch((e) => setError(e.message));
  }, [isOpen, setError]);

  const project = projects.find((p) => p.id === projectId);
  const cost = parseFloat(impactOnCost || '0') || 0;

  const save = (submit: boolean) =>
    run(async () => {
      await onCreate({
        projectId,
        changeType,
        priority,
        title,
        description,
        reason,
        requestedByRole,
        impactOnCost: cost,
        impactOnSchedule: parseInt(impactOnSchedule || '0', 10) || 0,
        submit,
      });
      setTitle('');
      setDescription('');
      setReason('');
      setImpactOnCost('');
      setImpactOnSchedule('');
      onClose();
    });

  if (!isOpen) return null;

  const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500';
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-gradient-to-r from-blue-600 to-blue-700 text-white px-3 py-2 flex justify-between items-center rounded-t-lg">
          <div className="flex items-center space-x-3">
            <Plus className="h-6 w-6" />
            <h2 className="text-xl font-bold">Create New Change Order</h2>
          </div>
          <button onClick={onClose} className="text-white hover:text-gray-200">✕</button>
        </div>

        <div className="p-6 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Project *</label>
              <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className={input}>
                <option value="">Select Project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.projectCode ? `${p.projectCode} - ` : ''}{p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Priority *</label>
              <select value={priority} onChange={(e) => setPriority(e.target.value)} className={input}>
                {['Low', 'Medium', 'High', 'Critical'].map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Change Type *</label>
              <select value={changeType} onChange={(e) => setChangeType(e.target.value)} className={input}>
                {['Scope Change', 'Design Change', 'Material Change', 'Schedule Change', 'Other'].map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Requested By (role)</label>
              <select value={requestedByRole} onChange={(e) => setRequestedByRole(e.target.value)} className={input}>
                {['Client', 'Project Manager', 'Engineer', 'Site Supervisor'].map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Title *</label>
              <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Brief title" className={input} />
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Description *</label>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={4} className={input}
              placeholder="Detailed description of the proposed change..." />
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Reason for Change *</label>
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} className={input}
              placeholder="Justification and rationale for this change..." />
          </div>

          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
            <h3 className="text-sm font-semibold text-gray-900 mb-3">Impact Analysis</h3>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Cost Impact (₹)</label>
                <input type="number" value={impactOnCost} onChange={(e) => setImpactOnCost(e.target.value)} placeholder="0" className={input} />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Schedule Impact (days)</label>
                <input type="number" value={impactOnSchedule} onChange={(e) => setImpactOnSchedule(e.target.value)} placeholder="0" className={input} />
              </div>
            </div>
            {project && (
              <p className="text-xs text-gray-600 mt-3">
                Current project budget ₹{(project.budgetAllocated ?? 0).toLocaleString('en-IN')}
                {project.endDate ? `, ends ${String(project.endDate).slice(0, 10)}` : ''}. On approval the budget becomes
                ₹{((project.budgetAllocated ?? 0) + cost).toLocaleString('en-IN')}.
              </p>
            )}
          </div>
          <p className="text-xs text-gray-500">Add drawings or quotes from the Attachments action once the change order is saved.</p>
          <ErrorLine error={error} />
        </div>

        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 rounded-b-lg">
          <button onClick={onClose} className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100">Cancel</button>
          <button
            onClick={() => save(false)}
            disabled={busy || !projectId || !title.trim()}
            className="px-4 py-2 border border-blue-600 text-blue-700 rounded-lg hover:bg-blue-50 disabled:opacity-50"
          >
            Save Draft
          </button>
          <button
            onClick={() => save(true)}
            disabled={busy || !projectId || !title.trim() || !description.trim() || !reason.trim()}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed"
          >
            {busy ? 'Saving…' : 'Submit for Approval'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// MODAL 2: EDIT CHANGE ORDER MODAL (Green Gradient)
// ============================================================

interface EditChangeOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: ChangeOrder | null;
  onUpdate: (id: string, data: ChangeOrderInput) => Promise<void>;
}

const EDITABLE_STATUSES = ['Draft', 'Submitted', 'Rejected'];

export function EditChangeOrderModal({ isOpen, onClose, order, onUpdate }: EditChangeOrderModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [reason, setReason] = useState('');
  const [priority, setPriority] = useState('Medium');
  const [impactOnCost, setImpactOnCost] = useState('');
  const [impactOnSchedule, setImpactOnSchedule] = useState('');
  const { busy, error, run } = useAction();

  useEffect(() => {
    if (!order || !isOpen) return;
    setTitle(order.title || '');
    setDescription(order.description || '');
    setReason(order.reason || '');
    setPriority(order.priority || 'Medium');
    setImpactOnCost(String(order.impactOnCost ?? ''));
    setImpactOnSchedule(String(order.impactOnSchedule ?? ''));
  }, [order, isOpen]);

  if (!isOpen || !order) return null;
  const editable = EDITABLE_STATUSES.includes(order.status);

  const save = () =>
    run(async () => {
      await onUpdate(order.id, {
        title,
        description,
        reason,
        priority,
        impactOnCost: parseFloat(impactOnCost || '0') || 0,
        impactOnSchedule: parseInt(impactOnSchedule || '0', 10) || 0,
      });
      onClose();
    });

  const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 disabled:bg-gray-100';
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-gradient-to-r from-green-600 to-green-700 text-white px-3 py-2 flex justify-between items-center rounded-t-lg">
          <div className="flex items-center space-x-3">
            <FileEdit className="h-6 w-6" />
            <h2 className="text-xl font-bold">Edit {order.changeOrderNumber}</h2>
          </div>
          <button onClick={onClose} className="text-white hover:text-gray-200">✕</button>
        </div>
        <div className="p-6 space-y-3">
          {!editable && (
            <p className="text-sm bg-yellow-50 border border-yellow-200 rounded p-2 text-yellow-800">
              This change order is {order.status} and can no longer be edited.
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Title</label>
              <input disabled={!editable} value={title} onChange={(e) => setTitle(e.target.value)} className={input} />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Priority</label>
              <select disabled={!editable} value={priority} onChange={(e) => setPriority(e.target.value)} className={input}>
                {['Low', 'Medium', 'High', 'Critical'].map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Description</label>
            <textarea disabled={!editable} value={description} onChange={(e) => setDescription(e.target.value)} rows={4} className={input} />
          </div>
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Reason</label>
            <textarea disabled={!editable} value={reason} onChange={(e) => setReason(e.target.value)} rows={3} className={input} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Cost Impact (₹)</label>
              <input disabled={!editable} type="number" value={impactOnCost} onChange={(e) => setImpactOnCost(e.target.value)} className={input} />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Schedule Impact (days)</label>
              <input disabled={!editable} type="number" value={impactOnSchedule} onChange={(e) => setImpactOnSchedule(e.target.value)} className={input} />
            </div>
          </div>
          <ErrorLine error={error} />
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 rounded-b-lg">
          <button onClick={onClose} className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100">Cancel</button>
          <button onClick={save} disabled={busy || !editable || !title.trim()}
            className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-gray-300">
            {busy ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// MODAL 3: APPROVE/REJECT MODAL (Purple Gradient)
// ============================================================

interface ApprovalModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: ChangeOrder | null;
  onSubmit: (id: string) => Promise<void>;
  onDecide: (id: string, decision: 'Approved' | 'Rejected', remarks: string) => Promise<void>;
}

export function ApprovalModal({ isOpen, onClose, order, onSubmit, onDecide }: ApprovalModalProps) {
  const [decision, setDecision] = useState<'Approved' | 'Rejected'>('Approved');
  const [remarks, setRemarks] = useState('');
  const { busy, error, run } = useAction();

  if (!isOpen || !order) return null;
  const awaiting = order.status === 'Submitted';
  const draft = order.status === 'Draft' || order.status === 'Rejected';

  const decide = () =>
    run(async () => {
      await onDecide(order.id, decision, remarks);
      setRemarks('');
      onClose();
    });
  const submit = () =>
    run(async () => {
      await onSubmit(order.id);
      onClose();
    });

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-gradient-to-r from-purple-600 to-purple-700 text-white px-3 py-2 flex justify-between items-center rounded-t-lg">
          <div className="flex items-center space-x-3">
            <CheckCircle className="h-6 w-6" />
            <h2 className="text-xl font-bold">Approve/Reject Change Order</h2>
          </div>
          <button onClick={onClose} className="text-white hover:text-gray-200">✕</button>
        </div>
        <div className="p-6 space-y-3">
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 text-sm">
            <p className="font-semibold text-gray-900">{order.changeOrderNumber} — {order.title}</p>
            <p className="text-gray-600">{order.projectName} · status {order.status}</p>
            <p className="text-gray-600 mt-1">
              Cost impact ₹{(order.impactOnCost ?? 0).toLocaleString('en-IN')} · schedule impact {order.impactOnSchedule} days.
              Approving adds these to the project budget (₹{(order.originalBudget ?? 0).toLocaleString('en-IN')} → ₹
              {(order.originalBudget + order.impactOnCost).toLocaleString('en-IN')}) and end date.
            </p>
            {order.rejectionReason && <p className="text-red-700 mt-1">Last rejection: {order.rejectionReason}</p>}
          </div>

          {draft && (
            <p className="text-sm text-gray-700">
              This change order is {(order.status ?? '').toLowerCase()}. Submit it so another user can approve or reject it.
            </p>
          )}
          {!awaiting && !draft && <p className="text-sm text-gray-700">This change order has already been decided ({order.status}).</p>}

          {awaiting && (
            <>
              <div className="flex gap-2">
                {(['Approved', 'Rejected'] as const).map((d) => (
                  <button
                    key={d}
                    onClick={() => setDecision(d)}
                    className={`flex-1 px-4 py-2 rounded-lg border-2 ${
                      decision === d
                        ? d === 'Approved' ? 'border-green-600 bg-green-50 text-green-700' : 'border-red-600 bg-red-50 text-red-700'
                        : 'border-gray-300 text-gray-700'
                    }`}
                  >
                    {d === 'Approved' ? 'Approve' : 'Reject'}
                  </button>
                ))}
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  {decision === 'Approved' ? 'Approval remarks / conditions' : 'Rejection reason *'}
                </label>
                <textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} rows={3}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500" />
              </div>
              <p className="text-xs text-gray-500">You cannot decide on a change order you raised or submitted yourself.</p>
            </>
          )}
          <ErrorLine error={error} />
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 rounded-b-lg">
          <button onClick={onClose} className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100">Cancel</button>
          {draft && (
            <button onClick={submit} disabled={busy} className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:bg-gray-300">
              {busy ? 'Submitting…' : 'Submit for Approval'}
            </button>
          )}
          {awaiting && (
            <button
              onClick={decide}
              disabled={busy || (decision === 'Rejected' && !remarks.trim())}
              className={`px-4 py-2 text-white rounded-lg disabled:bg-gray-300 ${
                decision === 'Approved' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'
              }`}
            >
              {busy ? 'Saving…' : `${decision === 'Approved' ? 'Approve' : 'Reject'} Change Order`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================
// MODAL 4: IMPACT ANALYSIS MODAL (Orange Gradient)
// ============================================================

interface ImpactAnalysisModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: ChangeOrder | null;
}

export function ImpactAnalysisModal({ isOpen, onClose, order }: ImpactAnalysisModalProps) {
  if (!isOpen || !order) return null;

  const budgetImpactPercent = percentText(order.impactOnCost, order.originalBudget, 2);
  const scheduleImpactPercent = percentText(order.impactOnSchedule, 30, 2); // Assuming 30-day baseline

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg shadow-xl w-full  max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-gradient-to-r from-orange-600 to-orange-700 text-white px-3 py-2 flex justify-between items-center rounded-t-lg">
          <div className="flex items-center space-x-3">
            <TrendingUp className="h-6 w-6" />
            <h2 className="text-xl font-bold">Impact Analysis</h2>
          </div>
          <button onClick={onClose} className="text-white hover:text-gray-200">
            ✕
          </button>
        </div>

        <div className="p-6 space-y-3">
          {/* Change Order Info */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
            <h3 className="text-lg font-semibold text-gray-900 mb-1">{order.title}</h3>
            <p className="text-sm text-gray-600">{order.changeOrderNumber} | {order.projectName}</p>
          </div>

          {/* Cost Impact */}
          <div className="bg-white border border-gray-200 rounded-lg p-5">
            <h3 className="text-lg font-semibold text-gray-900 mb-2 flex items-center">
              <DollarSign className="h-5 w-5 mr-2 text-orange-600" />
              Cost Impact Analysis
            </h3>
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-2">
                <div className="bg-blue-50 p-3 rounded-lg">
                  <p className="text-xs text-gray-600 mb-1">Original Budget</p>
                  <p className="text-xl font-bold text-blue-700">₹{((Number(order.originalBudget) || 0) / 100000).toFixed(2)}L</p>
                </div>
                <div className="bg-red-50 p-3 rounded-lg">
                  <p className="text-xs text-gray-600 mb-1">Cost Impact</p>
                  <p className="text-xl font-bold text-red-700">+₹{((Number(order.impactOnCost) || 0) / 100000).toFixed(2)}L</p>
                </div>
                <div className="bg-purple-50 p-3 rounded-lg">
                  <p className="text-xs text-gray-600 mb-1">Revised Budget</p>
                  <p className="text-xl font-bold text-purple-700">₹{((Number(order.revisedBudget) || 0) / 100000).toFixed(2)}L</p>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-sm mb-2">
                  <span className="font-medium text-gray-700">Budget Increase</span>
                  <span className="font-bold text-red-600">{budgetImpactPercent}%</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-3">
                  <div
                    className="bg-red-500 h-3 rounded-full"
                    style={{ width: `${Math.min(parseFloat(budgetImpactPercent), 100)}%` }}
                  />
                </div>
              </div>

              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
                <p className="text-sm text-gray-700">
                  <span className="font-semibold">Financial Impact:</span> The proposed change will increase the project
                  budget by {budgetImpactPercent}%, requiring additional funding approval for the cost overrun.
                </p>
              </div>
            </div>
          </div>

          {/* Schedule Impact */}
          <div className="bg-white border border-gray-200 rounded-lg p-5">
            <h3 className="text-lg font-semibold text-gray-900 mb-2 flex items-center">
              <Calendar className="h-5 w-5 mr-2 text-orange-600" />
              Schedule Impact Analysis
            </h3>
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-2">
                <div className="bg-blue-50 p-3 rounded-lg">
                  <p className="text-xs text-gray-600 mb-1">Original End Date</p>
                  <p className="text-lg font-bold text-blue-700">{order.originalEndDate}</p>
                </div>
                <div className={`p-4 rounded-lg ${order.impactOnSchedule > 0 ? 'bg-red-50' : 'bg-green-50'}`}>
                  <p className="text-xs text-gray-600 mb-1">Schedule Impact</p>
                  <p className={`text-lg font-bold ${order.impactOnSchedule > 0 ? 'text-red-700' : 'text-green-700'}`}>
                    {order.impactOnSchedule > 0 ? '+' : ''}{order.impactOnSchedule} days
                  </p>
                </div>
                <div className="bg-purple-50 p-3 rounded-lg">
                  <p className="text-xs text-gray-600 mb-1">Revised End Date</p>
                  <p className="text-lg font-bold text-purple-700">{order.revisedEndDate}</p>
                </div>
              </div>

              {order.impactOnSchedule !== 0 && (
                <>
                  <div>
                    <div className="flex justify-between text-sm mb-2">
                      <span className="font-medium text-gray-700">Schedule Change</span>
                      <span className={`font-bold ${order.impactOnSchedule > 0 ? 'text-red-600' : 'text-green-600'}`}>
                        {Math.abs(parseFloat(scheduleImpactPercent))}%
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-3">
                      <div
                        className={order.impactOnSchedule > 0 ? 'bg-red-500 h-3 rounded-full' : 'bg-green-500 h-3 rounded-full'}
                        style={{ width: `${Math.min(Math.abs(parseFloat(scheduleImpactPercent)), 100)}%` }}
                      />
                    </div>
                  </div>

                  <div className={`border rounded-lg p-3 ${order.impactOnSchedule > 0 ? 'bg-red-50 border-red-200' : 'bg-green-50 border-green-200'}`}>
                    <p className="text-sm text-gray-700">
                      <span className="font-semibold">Timeline Impact:</span>{' '}
                      {order.impactOnSchedule > 0
                        ? `This change will delay the project completion by ${order.impactOnSchedule} days, potentially affecting downstream activities.`
                        : `This change will accelerate the project completion by ${Math.abs(order.impactOnSchedule)} days through optimized scheduling.`}
                    </p>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Resource Impact */}
          <div className="bg-white border border-gray-200 rounded-lg p-5">
            <h3 className="text-lg font-semibold text-gray-900 mb-2 flex items-center">
              <Users className="h-5 w-5 mr-2 text-orange-600" />
              Resource & Risk Assessment
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <h4 className="text-sm font-semibold text-gray-700 mb-2">Resource Requirements</h4>
                <ul className="text-sm text-gray-600 space-y-1">
                  <li>• Additional manpower may be required</li>
                  <li>• Material procurement timeline affected</li>
                  <li>• Equipment availability to be verified</li>
                  <li>• Subcontractor coordination needed</li>
                </ul>
              </div>
              <div>
                <h4 className="text-sm font-semibold text-gray-700 mb-2">Associated Risks</h4>
                <ul className="text-sm text-gray-600 space-y-1">
                  <li>• Budget overrun risk: Medium</li>
                  <li>• Schedule delay risk: {order.impactOnSchedule > 5 ? 'High' : 'Low'}</li>
                  <li>• Quality impact: Low</li>
                  <li>• Stakeholder approval: Required</li>
                </ul>
              </div>
            </div>
          </div>

          {/* Recommendation */}
          <div className="bg-gradient-to-r from-blue-50 to-purple-50 border border-blue-200 rounded-lg p-3">
            <h4 className="text-sm font-semibold text-gray-900 mb-2">Recommendation</h4>
            <p className="text-sm text-gray-700">
              {parseFloat(budgetImpactPercent) < 5 && Math.abs(order.impactOnSchedule) < 7
                ? 'The change order has minimal impact on project parameters. Recommend approval with standard review.'
                : parseFloat(budgetImpactPercent) > 10 || Math.abs(order.impactOnSchedule) > 14
                ? 'The change order has significant impact on budget and schedule. Recommend detailed review with stakeholder consultation before approval.'
                : 'The change order has moderate impact. Recommend management review and client notification before proceeding.'}
            </p>
          </div>
        </div>

        <div className="bg-gray-50 px-3 py-2 flex justify-end rounded-b-lg">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700"
          >
            Close Analysis
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// MODAL 5: IMPLEMENTATION TRACKING MODAL (Indigo Gradient)
// ============================================================

interface ImplementationTrackingModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: ChangeOrder | null;
  onUpdateStatus: (id: string, progress: number, notes: string) => Promise<void>;
}

export function ImplementationTrackingModal({ isOpen, onClose, order, onUpdateStatus }: ImplementationTrackingModalProps) {
  const [progress, setProgress] = useState(0);
  const [notes, setNotes] = useState('');
  const { busy, error, run } = useAction();

  useEffect(() => {
    if (order && isOpen) {
      setProgress(order.implementationProgress ?? 0);
      setNotes('');
    }
  }, [order, isOpen]);

  if (!isOpen || !order) return null;
  const allowed = order.status === 'Approved' || order.status === 'In Progress';

  const save = () =>
    run(async () => {
      await onUpdateStatus(order.id, progress, notes);
      onClose();
    });

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-gradient-to-r from-indigo-600 to-indigo-700 text-white px-3 py-2 flex justify-between items-center rounded-t-lg">
          <div className="flex items-center space-x-3">
            <Settings className="h-6 w-6" />
            <h2 className="text-xl font-bold">Implementation Tracking</h2>
          </div>
          <button onClick={onClose} className="text-white hover:text-gray-200">✕</button>
        </div>
        <div className="p-6 space-y-3">
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 text-sm">
            <p className="font-semibold text-gray-900">{order.changeOrderNumber} — {order.title}</p>
            <p className="text-gray-600">
              Status {order.status}
              {order.implementationDate ? ` · started ${order.implementationDate}` : ''}
              {order.completionDate ? ` · completed ${order.completionDate}` : ''}
            </p>
            {order.implementationNotes && <p className="text-gray-600 mt-1">Last note: {order.implementationNotes}</p>}
          </div>
          {!allowed && (
            <p className="text-sm text-gray-700">
              {order.status === 'Completed'
                ? 'This change order has been implemented.'
                : 'Implementation can be tracked once the change order is approved.'}
            </p>
          )}
          {allowed && (
            <>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Progress: {progress}%</label>
                <input type="range" min={0} max={100} step={5} value={progress}
                  onChange={(e) => setProgress(parseInt(e.target.value, 10))} className="w-full" />
                <div className="w-full bg-gray-200 rounded-full h-2 mt-2">
                  <div className="bg-indigo-600 h-2 rounded-full" style={{ width: `${progress}%` }} />
                </div>
                <p className="text-xs text-gray-500 mt-1">100% marks the change order Completed.</p>
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Notes</label>
                <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3}
                  placeholder="What was done, issues encountered..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500" />
              </div>
            </>
          )}
          <ErrorLine error={error} />
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 rounded-b-lg">
          <button onClick={onClose} className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100">Close</button>
          {allowed && (
            <button onClick={save} disabled={busy} className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:bg-gray-300">
              {busy ? 'Saving…' : 'Update Progress'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================
// MODAL 6: CHANGE ORDER HISTORY MODAL (Teal Gradient)
// ============================================================

interface ChangeOrderHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: ChangeOrder | null;
}

export function ChangeOrderHistoryModal({ isOpen, onClose, order }: ChangeOrderHistoryModalProps) {
  const [files, setFiles] = useState<ChangeOrderAttachment[]>([]);
  useEffect(() => {
    if (!isOpen || !order) return;
    changeOrdersService.attachments(order.id).then(setFiles).catch(() => setFiles([]));
  }, [isOpen, order]);

  if (!isOpen || !order) return null;
  const entries = order.history?.length
    ? order.history
    : [{ at: order.requestDate, by: order.requestedBy, action: 'Created', status: order.status }];

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-gradient-to-r from-teal-600 to-teal-700 text-white px-3 py-2 flex justify-between items-center rounded-t-lg">
          <div className="flex items-center space-x-3">
            <History className="h-6 w-6" />
            <h2 className="text-xl font-bold">Change Order History</h2>
          </div>
          <button onClick={onClose} className="text-white hover:text-gray-200">✕</button>
        </div>
        <div className="p-6 space-y-3">
          <p className="text-sm text-gray-700">
            <span className="font-semibold">{order.changeOrderNumber}</span> — {order.title}
          </p>
          <ol className="space-y-2">
            {[...entries].reverse().map((h, i) => (
              <li key={i} className="border-l-4 border-teal-500 bg-gray-50 rounded p-3">
                <div className="flex justify-between text-sm">
                  <span className="font-semibold text-gray-900">{h.action}</span>
                  <span className="text-gray-500">{h.at ? dateTimeText(h.at) : ''}</span>
                </div>
                <p className="text-xs text-gray-600">by {h.by}{h.status ? ` · ${h.status}` : ''}</p>
                {h.details && <p className="text-sm text-gray-700 mt-1">{h.details}</p>}
              </li>
            ))}
          </ol>
          {files.length > 0 && (
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
              <h4 className="text-sm font-semibold text-gray-900 mb-3">Attachments ({files.length})</h4>
              <div className="space-y-2">
                {files.map((f) => (
                  <div key={f.id} className="flex items-center justify-between text-sm">
                    <div className="flex items-center space-x-2">
                      <FileText className="h-4 w-4 text-gray-600" />
                      <span className="text-gray-700">{f.fileName}</span>
                    </div>
                    <a href={changeOrdersService.fileUrl(f.id)} className="text-teal-600 hover:text-teal-700 text-xs">Download</a>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end rounded-b-lg">
          <button onClick={onClose} className="px-4 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700">Close</button>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// MODAL 7: BULK CHANGE ORDER MODAL (Yellow Gradient)
// ============================================================

type BulkAction = 'submit' | 'approve' | 'reject' | 'delete';

interface BulkChangeOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  orders: ChangeOrder[];
  onBulkAction: (action: BulkAction, ids: string[], remarks: string) => Promise<string>;
}

const BULK_ELIGIBLE: Record<BulkAction, string[]> = {
  submit: ['Draft', 'Rejected'],
  approve: ['Submitted'],
  reject: ['Submitted'],
  delete: ['Draft'],
};

export function BulkChangeOrderModal({ isOpen, onClose, orders, onBulkAction }: BulkChangeOrderModalProps) {
  const [action, setAction] = useState<BulkAction>('approve');
  const [selected, setSelected] = useState<string[]>([]);
  const [remarks, setRemarks] = useState('');
  const [result, setResult] = useState<string | null>(null);
  const { busy, error, run } = useAction();

  if (!isOpen) return null;
  const eligible = orders.filter((o) => BULK_ELIGIBLE[action].includes(o.status));
  const toggle = (id: string) => setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const apply = () =>
    run(async () => {
      const ids = selected.filter((id) => eligible.some((o) => o.id === id));
      setResult(await onBulkAction(action, ids, remarks));
      setSelected([]);
    });

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-gradient-to-r from-yellow-500 to-yellow-600 text-white px-3 py-2 flex justify-between items-center rounded-t-lg">
          <div className="flex items-center space-x-3">
            <FileEdit className="h-6 w-6" />
            <h2 className="text-xl font-bold">Bulk Actions</h2>
          </div>
          <button onClick={onClose} className="text-white hover:text-gray-200">✕</button>
        </div>
        <div className="p-6 space-y-3">
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Action</label>
            <select value={action} onChange={(e) => { setAction(e.target.value as BulkAction); setSelected([]); setResult(null); }}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg">
              <option value="submit">Submit for approval (drafts)</option>
              <option value="approve">Approve (submitted)</option>
              <option value="reject">Reject (submitted)</option>
              <option value="delete">Delete (drafts only)</option>
            </select>
          </div>
          <div>
            <div className="flex justify-between mb-2">
              <label className="text-sm font-semibold text-gray-700">Change orders ({eligible.length})</label>
              <button onClick={() => setSelected(selected.length === eligible.length ? [] : eligible.map((o) => o.id))}
                className="text-xs text-blue-600 hover:underline">
                {selected.length === eligible.length && eligible.length > 0 ? 'Clear' : 'Select all'}
              </button>
            </div>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {eligible.length === 0 && <p className="text-sm text-gray-500">No change orders can take this action.</p>}
              {eligible.map((o) => (
                <label key={o.id} className="flex items-center space-x-3 bg-gray-50 border border-gray-200 rounded-lg p-3 cursor-pointer">
                  <input type="checkbox" checked={selected.includes(o.id)} onChange={() => toggle(o.id)} />
                  <div className="text-sm">
                    <p className="font-medium text-gray-900">{o.changeOrderNumber} — {o.title}</p>
                    <p className="text-xs text-gray-500">{o.projectName} · ₹{(o.impactOnCost ?? 0).toLocaleString('en-IN')}</p>
                  </div>
                </label>
              ))}
            </div>
          </div>
          {(action === 'approve' || action === 'reject') && (
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                {action === 'reject' ? 'Rejection reason *' : 'Remarks'}
              </label>
              <textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} rows={2}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
            </div>
          )}
          {result && <p className="text-sm text-gray-800 bg-yellow-50 border border-yellow-200 rounded p-2 whitespace-pre-line">{result}</p>}
          <ErrorLine error={error} />
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 rounded-b-lg">
          <button onClick={onClose} className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100">Close</button>
          <button onClick={apply} disabled={busy || selected.length === 0 || (action === 'reject' && !remarks.trim())}
            className="px-4 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 disabled:bg-gray-300">
            {busy ? 'Working…' : `Apply to ${selected.length}`}
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// MODAL 8: ATTACHMENT MANAGEMENT MODAL (Pink Gradient)
// ============================================================

interface AttachmentManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: ChangeOrder | null;
  onChanged?: () => void;
}

export function AttachmentManagementModal({ isOpen, onClose, order, onChanged }: AttachmentManagementModalProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [existing, setExisting] = useState<ChangeOrderAttachment[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const { busy, error, run } = useAction();

  const load = useCallback(async () => {
    if (order) setExisting(await changeOrdersService.attachments(order.id));
  }, [order]);

  useEffect(() => {
    if (isOpen) load().catch(() => setExisting([]));
  }, [isOpen, load]);

  if (!isOpen || !order) return null;

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(e.type === 'dragenter' || e.type === 'dragover');
  };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files?.length) setFiles(Array.from(e.dataTransfer.files));
  };
  const upload = () =>
    run(async () => {
      await changeOrdersService.upload(order.id, files);
      setFiles([]);
      await load();
      onChanged?.();
    });
  const remove = (id: string) =>
    run(async () => {
      await changeOrdersService.removeAttachment(id);
      await load();
      onChanged?.();
    });

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-gradient-to-r from-pink-600 to-pink-700 text-white px-3 py-2 flex justify-between items-center rounded-t-lg">
          <div className="flex items-center space-x-3">
            <Upload className="h-6 w-6" />
            <h2 className="text-xl font-bold">Attachment Management</h2>
          </div>
          <button onClick={onClose} className="text-white hover:text-gray-200">✕</button>
        </div>
        <div className="p-6 space-y-3">
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
            <p className="text-sm text-gray-700">
              <span className="font-semibold">Change Order:</span> {order.changeOrderNumber} | {order.title}
            </p>
          </div>
          <div
            className={`border-2 border-dashed rounded-lg p-8 text-center ${dragActive ? 'border-pink-500 bg-pink-50' : 'border-gray-300 bg-gray-50'}`}
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
          >
            <Upload className="h-12 w-12 text-gray-400 mb-3 mx-auto" />
            <p className="text-sm text-gray-600 mb-2">Drag and drop files here, or click to select</p>
            <input type="file" multiple onChange={(e) => e.target.files && setFiles(Array.from(e.target.files))} className="hidden" id="co-file-upload" />
            <label htmlFor="co-file-upload" className="inline-block px-4 py-2 bg-pink-600 text-white rounded-lg hover:bg-pink-700 cursor-pointer">
              Select Files
            </label>
            {files.length > 0 && (
              <ul className="mt-4 text-left text-sm text-gray-600 space-y-1">
                {files.map((f, i) => (
                  <li key={i} className="flex justify-between bg-white px-3 py-2 rounded border border-gray-200">
                    <span>{f.name}</span>
                    <span className="text-xs text-gray-500">{(f.size / 1024).toFixed(1)} KB</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <h3 className="text-sm font-semibold text-gray-700 mb-3">Existing Attachments ({existing.length})</h3>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {existing.length === 0 && <p className="text-sm text-gray-500">No attachments yet.</p>}
              {existing.map((a) => (
                <div key={a.id} className="flex items-center justify-between bg-gray-50 border border-gray-200 rounded-lg p-3">
                  <div className="flex items-center space-x-3">
                    <FileText className="h-5 w-5 text-gray-600" />
                    <div>
                      <p className="text-sm font-medium text-gray-900">{a.fileName}</p>
                      <p className="text-xs text-gray-500">
                        {a.size ? `${(a.size / 1024).toFixed(1)} KB` : ''}
                        {a.createdAt ? ` • ${String(a.createdAt).slice(0, 10)}` : ''}
                        {a.uploadedBy ? ` • ${a.uploadedBy}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-2">
                    <a href={changeOrdersService.fileUrl(a.id)} className="p-1 text-blue-600 hover:text-blue-700" title="Download">
                      <Download className="h-4 w-4" />
                    </a>
                    <button onClick={() => remove(a.id)} disabled={busy} className="p-1 text-red-600 hover:text-red-700" title="Delete">
                      <XCircle className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <ErrorLine error={error} />
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 rounded-b-lg">
          <button onClick={onClose} className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100">Close</button>
          <button onClick={upload} disabled={busy || files.length === 0}
            className="px-4 py-2 bg-pink-600 text-white rounded-lg hover:bg-pink-700 disabled:bg-gray-300">
            {busy ? 'Uploading…' : `Upload ${files.length || ''} File(s)`}
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// MODAL 9: FINANCIAL IMPACT DASHBOARD MODAL (Gray Gradient)
// ============================================================

interface FinancialImpactDashboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  orders: ChangeOrder[];
}

export function FinancialImpactDashboardModal({ isOpen, onClose, orders }: FinancialImpactDashboardModalProps) {
  if (!isOpen) return null;

  const totalImpact = orders.reduce((sum, order) => sum + (Number(order.impactOnCost) || 0), 0);
  const approvedImpact = orders
    .filter((o) => o.status === 'Approved' || o.status === 'In Progress' || o.status === 'Completed')
    .reduce((sum, order) => sum + (Number(order.impactOnCost) || 0), 0);
  const pendingImpact = orders
    .filter((o) => o.status === 'Pending' || o.status === 'Under Review')
    .reduce((sum, order) => sum + (Number(order.impactOnCost) || 0), 0);

  const byType = orders.reduce((acc, order) => {
    acc[order.changeType] = (acc[order.changeType] || 0) + order.impactOnCost;
    return acc;
  }, {} as Record<string, number>);

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg shadow-xl w-full  max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-gradient-to-r from-gray-700 to-gray-800 text-white px-3 py-2 flex justify-between items-center rounded-t-lg">
          <div className="flex items-center space-x-3">
            <BarChart3 className="h-6 w-6" />
            <h2 className="text-xl font-bold">Financial Impact Dashboard</h2>
          </div>
          <button onClick={onClose} className="text-white hover:text-gray-200">
            ✕
          </button>
        </div>

        <div className="p-6 space-y-3">
          {/* Summary Cards */}
          <div className="grid grid-cols-3 gap-2">
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-5">
              <p className="text-sm text-gray-600 mb-1">Total Cost Impact</p>
              <p className="text-3xl font-bold text-blue-700">₹{(totalImpact / 100000).toFixed(2)}L</p>
              <p className="text-xs text-gray-500 mt-1">{orders.length} change orders</p>
            </div>
            <div className="bg-green-50 border border-green-200 rounded-lg p-5">
              <p className="text-sm text-gray-600 mb-1">Approved Impact</p>
              <p className="text-3xl font-bold text-green-700">₹{(approvedImpact / 100000).toFixed(2)}L</p>
              <p className="text-xs text-gray-500 mt-1">
                {percentText(approvedImpact, totalImpact, 0)}% of total
              </p>
            </div>
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-5">
              <p className="text-sm text-gray-600 mb-1">Pending Impact</p>
              <p className="text-3xl font-bold text-yellow-700">₹{(pendingImpact / 100000).toFixed(2)}L</p>
              <p className="text-xs text-gray-500 mt-1">
                {percentText(pendingImpact, totalImpact, 0)}% of total
              </p>
            </div>
          </div>

          {/* By Change Type */}
          <div className="bg-white border border-gray-200 rounded-lg p-5">
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Cost Impact by Change Type</h3>
            <div className="space-y-3">
              {Object.entries(byType).map(([type, amount]) => {
                const percentage = (amount / totalImpact) * 100;
                return (
                  <div key={type}>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="font-medium text-gray-700">{type}</span>
                      <span className="font-semibold text-gray-900">
                        ₹{(amount / 100000).toFixed(2)}L ({percentage.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div
                        className="bg-blue-600 h-2 rounded-full"
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Top Cost Impact Orders */}
          <div className="bg-white border border-gray-200 rounded-lg p-5">
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Top 5 Cost Impact Change Orders</h3>
            <div className="space-y-2">
              {orders
                .sort((a, b) => b.impactOnCost - a.impactOnCost)
                .slice(0, 5)
                .map((order, index) => (
                  <div key={order.id} className="flex items-center justify-between bg-gray-50 rounded-lg p-3">
                    <div className="flex items-center space-x-3">
                      <div className="w-6 h-6 bg-gray-700 text-white rounded-full flex items-center justify-center text-xs font-bold">
                        {index + 1}
                      </div>
                      <div>
                        <p className="text-sm font-medium text-gray-900">{order.title}</p>
                        <p className="text-xs text-gray-500">{order.changeOrderNumber} • {order.projectName}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-red-600">₹{((Number(order.impactOnCost) || 0) / 100000).toFixed(2)}L</p>
                      <p className="text-xs text-gray-500">{order.status}</p>
                    </div>
                  </div>
                ))}
            </div>
          </div>

          {/* Status Distribution */}
          <div className="bg-white border border-gray-200 rounded-lg p-5">
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Change Orders by Status</h3>
            <div className="grid grid-cols-3 gap-3">
              {['Pending', 'Under Review', 'Approved', 'Rejected', 'In Progress', 'Completed'].map((status) => {
                const count = orders.filter((o) => o.status === status).length;
                const statusImpact = orders
                  .filter((o) => o.status === status)
                  .reduce((sum, o) => sum + (Number(o.impactOnCost) || 0), 0);
                return (
                  <div key={status} className="bg-gray-50 border border-gray-200 rounded-lg p-3">
                    <p className="text-xs text-gray-600">{status}</p>
                    <p className="text-lg font-bold text-gray-900">{count}</p>
                    <p className="text-xs text-gray-500">₹{(statusImpact / 100000).toFixed(2)}L</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 rounded-b-lg">
          <button
            onClick={onClose}
            className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100 flex items-center space-x-2"
          >
            <Download className="h-4 w-4" />
            <span>Export Report</span>
          </button>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-gray-700 text-white rounded-lg hover:bg-gray-800"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// MODAL 10: SCHEDULE IMPACT ANALYSIS MODAL (Red Gradient)
// ============================================================

interface ScheduleImpactAnalysisModalProps {
  isOpen: boolean;
  onClose: () => void;
  orders: ChangeOrder[];
}

export function ScheduleImpactAnalysisModal({ isOpen, onClose, orders }: ScheduleImpactAnalysisModalProps) {
  if (!isOpen) return null;

  const totalScheduleImpact = orders.reduce((sum, order) => sum + (Number(order.impactOnSchedule) || 0), 0);
  const avgScheduleImpact = (totalScheduleImpact / orders.length).toFixed(1);
  const delayedOrders = orders.filter((o) => o.impactOnSchedule > 0);
  const acceleratedOrders = orders.filter((o) => o.impactOnSchedule < 0);

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg shadow-xl w-full  max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-gradient-to-r from-red-600 to-red-700 text-white px-3 py-2 flex justify-between items-center rounded-t-lg">
          <div className="flex items-center space-x-3">
            <Calendar className="h-6 w-6" />
            <h2 className="text-xl font-bold">Schedule Impact Analysis</h2>
          </div>
          <button onClick={onClose} className="text-white hover:text-gray-200">
            ✕
          </button>
        </div>

        <div className="p-6 space-y-3">
          {/* Summary Cards */}
          <div className="grid grid-cols-3 gap-2">
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-5">
              <p className="text-sm text-gray-600 mb-1">Total Schedule Impact</p>
              <p className="text-3xl font-bold text-blue-700">{totalScheduleImpact} days</p>
              <p className="text-xs text-gray-500 mt-1">Across {orders.length} change orders</p>
            </div>
            <div className="bg-red-50 border border-red-200 rounded-lg p-5">
              <p className="text-sm text-gray-600 mb-1">Delayed Orders</p>
              <p className="text-3xl font-bold text-red-700">{delayedOrders.length}</p>
              <p className="text-xs text-gray-500 mt-1">
                +{delayedOrders.reduce((sum, o) => sum + (Number(o.impactOnSchedule) || 0), 0)} days total
              </p>
            </div>
            <div className="bg-green-50 border border-green-200 rounded-lg p-5">
              <p className="text-sm text-gray-600 mb-1">Accelerated Orders</p>
              <p className="text-3xl font-bold text-green-700">{acceleratedOrders.length}</p>
              <p className="text-xs text-gray-500 mt-1">
                {acceleratedOrders.reduce((sum, o) => sum + (Number(o.impactOnSchedule) || 0), 0)} days saved
              </p>
            </div>
          </div>

          {/* Delayed Orders */}
          <div className="bg-white border border-gray-200 rounded-lg p-5">
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Change Orders Causing Delays</h3>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {delayedOrders
                .sort((a, b) => b.impactOnSchedule - a.impactOnSchedule)
                .map((order) => (
                  <div key={order.id} className="flex items-center justify-between bg-red-50 rounded-lg p-3">
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-900">{order.title}</p>
                      <p className="text-xs text-gray-500">{order.changeOrderNumber} • {order.projectName}</p>
                    </div>
                    <div className="text-right ml-4">
                      <p className="text-sm font-bold text-red-600">+{order.impactOnSchedule} days</p>
                      <p className="text-xs text-gray-500">{order.status}</p>
                    </div>
                  </div>
                ))}
            </div>
          </div>

          {/* Critical Path Impact */}
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
            <h3 className="text-sm font-semibold text-gray-900 mb-3">Critical Path Impact Warning</h3>
            <p className="text-sm text-gray-700 mb-3">
              The cumulative schedule impact of {totalScheduleImpact} days may affect project milestones and delivery commitments.
            </p>
            <div className="space-y-2">
              <div className="flex items-center text-sm">
                <AlertTriangle className="h-4 w-4 text-yellow-600 mr-2" />
                <span className="text-gray-700">
                  <span className="font-semibold">{delayedOrders.filter((o) => o.impactOnSchedule > 7).length}</span> change
                  orders with delays exceeding 7 days
                </span>
              </div>
              <div className="flex items-center text-sm">
                <AlertTriangle className="h-4 w-4 text-red-600 mr-2" />
                <span className="text-gray-700">
                  <span className="font-semibold">{delayedOrders.filter((o) => o.impactOnSchedule > 14).length}</span> change
                  orders with delays exceeding 14 days
                </span>
              </div>
            </div>
          </div>

          {/* Mitigation Recommendations */}
          <div className="bg-white border border-gray-200 rounded-lg p-5">
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Mitigation Recommendations</h3>
            <ul className="space-y-2 text-sm text-gray-700">
              <li className="flex items-start">
                <span className="text-red-600 mr-2">•</span>
                <span>Review resource allocation to accelerate critical path activities</span>
              </li>
              <li className="flex items-start">
                <span className="text-red-600 mr-2">•</span>
                <span>Consider parallel execution of non-dependent change orders</span>
              </li>
              <li className="flex items-start">
                <span className="text-red-600 mr-2">•</span>
                <span>Expedite material procurement for high-impact change orders</span>
              </li>
              <li className="flex items-start">
                <span className="text-red-600 mr-2">•</span>
                <span>Update project stakeholders on revised timeline commitments</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 rounded-b-lg">
          <button
            onClick={onClose}
            className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100 flex items-center space-x-2"
          >
            <Download className="h-4 w-4" />
            <span>Export Report</span>
          </button>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// MODAL 11: EXPORT CHANGE ORDERS MODAL (Violet Gradient)
// ============================================================

interface ExportChangeOrdersModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExport: (format: string, options: any) => void;
}

export function ExportChangeOrdersModal({ isOpen, onClose, onExport }: ExportChangeOrdersModalProps) {
  const [format, setFormat] = useState('excel');
  const [includeAttachments, setIncludeAttachments] = useState(false);
  const [dateRange, setDateRange] = useState('all');
  const [statusFilter, setStatusFilter] = useState<string[]>([]);
  const [includeFields, setIncludeFields] = useState({
    basic: true,
    financial: true,
    schedule: true,
    approval: true,
    implementation: true,
  });

  const handleExport = () => {
    onExport(format, {
      includeAttachments,
      dateRange,
      statusFilter,
      includeFields,
    });
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-gradient-to-r from-violet-600 to-violet-700 text-white px-3 py-2 flex justify-between items-center rounded-t-lg">
          <div className="flex items-center space-x-3">
            <Download className="h-6 w-6" />
            <h2 className="text-xl font-bold">Export Change Orders</h2>
          </div>
          <button onClick={onClose} className="text-white hover:text-gray-200">
            ✕
          </button>
        </div>

        <div className="p-6 space-y-3">
          {/* Export Format */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-3">Export Format</label>
            <div className="grid grid-cols-3 gap-3">
              {[
                { value: 'excel', label: 'Excel (.xlsx)', icon: '📊' },
                { value: 'pdf', label: 'PDF Report', icon: '📄' },
                { value: 'csv', label: 'CSV', icon: '📋' },
              ].map((option) => (
                <button
                  key={option.value}
                  onClick={() => setFormat(option.value)}
                  className={`p-4 rounded-lg border-2 text-center transition-colors ${
                    format === option.value
                      ? 'border-violet-600 bg-violet-50'
                      : 'border-gray-200 bg-white hover:bg-gray-50'
                  }`}
                >
                  <div className="text-2xl mb-2">{option.icon}</div>
                  <div className="text-sm font-medium text-gray-900">{option.label}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Date Range */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Date Range</label>
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-violet-500"
            >
              <option value="all">All Time</option>
              <option value="today">Today</option>
              <option value="week">This Week</option>
              <option value="month">This Month</option>
              <option value="quarter">This Quarter</option>
              <option value="year">This Year</option>
              <option value="custom">Custom Range</option>
            </select>
          </div>

          {/* Status Filter */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Status Filter (Optional)</label>
            <div className="grid grid-cols-3 gap-2">
              {['Pending', 'Under Review', 'Approved', 'Rejected', 'In Progress', 'Completed'].map((status) => (
                <label key={status} className="flex items-center space-x-2 text-sm">
                  <input
                    type="checkbox"
                    checked={statusFilter.includes(status)}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setStatusFilter([...statusFilter, status]);
                      } else {
                        setStatusFilter(statusFilter.filter((s) => s !== status));
                      }
                    }}
                    className="h-4 w-4 text-violet-600 rounded"
                  />
                  <span className="text-gray-700">{status}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Include Fields */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Include Fields</label>
            <div className="space-y-2">
              {[
                { key: 'basic', label: 'Basic Information (Number, Title, Type, Priority)' },
                { key: 'financial', label: 'Financial Impact (Cost, Budget Changes)' },
                { key: 'schedule', label: 'Schedule Impact (Dates, Timeline Changes)' },
                { key: 'approval', label: 'Approval Details (Approver, Date, Remarks)' },
                { key: 'implementation', label: 'Implementation Status (Progress, Notes)' },
              ].map((field) => (
                <label key={field.key} className="flex items-center space-x-2 text-sm">
                  <input
                    type="checkbox"
                    checked={includeFields[field.key as keyof typeof includeFields]}
                    onChange={(e) =>
                      setIncludeFields({
                        ...includeFields,
                        [field.key]: e.target.checked,
                      })
                    }
                    className="h-4 w-4 text-violet-600 rounded"
                  />
                  <span className="text-gray-700">{field.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Additional Options */}
          <div>
            <label className="flex items-center space-x-2 text-sm">
              <input
                type="checkbox"
                checked={includeAttachments}
                onChange={(e) => setIncludeAttachments(e.target.checked)}
                className="h-4 w-4 text-violet-600 rounded"
              />
              <span className="text-gray-700 font-medium">Include attachments (ZIP file)</span>
            </label>
          </div>

          {/* Export Preview */}
          <div className="bg-violet-50 border border-violet-200 rounded-lg p-3">
            <h4 className="text-sm font-semibold text-gray-900 mb-2">Export Preview</h4>
            <div className="text-sm text-gray-700 space-y-1">
              <p>Format: <span className="font-medium">{format.toUpperCase()}</span></p>
              <p>Date Range: <span className="font-medium">{dateRange}</span></p>
              <p>Status Filters: <span className="font-medium">{statusFilter.length > 0 ? statusFilter.join(', ') : 'All'}</span></p>
              <p>Include Attachments: <span className="font-medium">{includeAttachments ? 'Yes' : 'No'}</span></p>
            </div>
          </div>
        </div>

        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 rounded-b-lg">
          <button
            onClick={onClose}
            className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100"
          >
            Cancel
          </button>
          <button
            onClick={handleExport}
            className="px-4 py-2 bg-violet-600 text-white rounded-lg hover:bg-violet-700 flex items-center space-x-2"
          >
            <Download className="h-4 w-4" />
            <span>Export</span>
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// MODAL 12: STAKEHOLDER NOTIFICATION MODAL (Cyan Gradient)
// ============================================================

interface StakeholderNotificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: ChangeOrder | null;
  onSendNotification: (id: string, data: { recipients: string[]; subject: string; message: string; includeDetails: boolean }) => Promise<string>;
}

export function StakeholderNotificationModal({ isOpen, onClose, order, onSendNotification }: StakeholderNotificationModalProps) {
  const [recipients, setRecipients] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [includeDetails, setIncludeDetails] = useState(true);
  const [result, setResult] = useState<string | null>(null);
  const { busy, error, run } = useAction();

  useEffect(() => {
    if (order && isOpen) {
      setSubject(`Change order ${order.changeOrderNumber}: ${order.title} (${order.status})`);
      setResult(null);
    }
  }, [order, isOpen]);

  if (!isOpen || !order) return null;
  const emails = recipients.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
  const invalid = emails.filter((e) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));

  const send = () =>
    run(async () => {
      setResult(await onSendNotification(order.id, { recipients: emails, subject, message, includeDetails }));
    });

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-gradient-to-r from-cyan-600 to-cyan-700 text-white px-3 py-2 flex justify-between items-center rounded-t-lg">
          <div className="flex items-center space-x-3">
            <Users className="h-6 w-6" />
            <h2 className="text-xl font-bold">Notify Stakeholders</h2>
          </div>
          <button onClick={onClose} className="text-white hover:text-gray-200">✕</button>
        </div>
        <div className="p-6 space-y-3">
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
            <h3 className="text-sm font-semibold text-gray-900">{order.title}</h3>
            <p className="text-xs text-gray-600 mt-1">{order.changeOrderNumber} | Status: {order.status}</p>
          </div>
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Recipients (emails, comma separated) *</label>
            <textarea value={recipients} onChange={(e) => setRecipients(e.target.value)} rows={2}
              placeholder="client@example.com, finance@example.com"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-cyan-500" />
            {invalid.length > 0 && <p className="text-xs text-red-600 mt-1">Not an email: {invalid.join(', ')}</p>}
          </div>
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Subject *</label>
            <input value={subject} onChange={(e) => setSubject(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-cyan-500" />
          </div>
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Message</label>
            <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={4}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-cyan-500" />
          </div>
          <label className="flex items-center space-x-2 text-sm text-gray-700">
            <input type="checkbox" checked={includeDetails} onChange={(e) => setIncludeDetails(e.target.checked)} />
            <span>Include change order details (cost and schedule impact)</span>
          </label>
          {result && <p className="text-sm bg-cyan-50 border border-cyan-200 rounded p-2 text-gray-800">{result}</p>}
          <ErrorLine error={error} />
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 rounded-b-lg">
          <button onClick={onClose} className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100">Close</button>
          <button onClick={send} disabled={busy || emails.length === 0 || invalid.length > 0 || !subject.trim()}
            className="px-4 py-2 bg-cyan-600 text-white rounded-lg hover:bg-cyan-700 disabled:bg-gray-300">
            {busy ? 'Sending…' : 'Send Email'}
          </button>
        </div>
      </div>
    </div>
  );
}
