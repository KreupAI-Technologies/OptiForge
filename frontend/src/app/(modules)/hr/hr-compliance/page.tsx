'use client';

import { ListSelect } from '@/components/ui/ListSelect';
import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { dateTimeText } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import {
  Shield,
  Scale,
  FileText,
  AlertTriangle,
  Users,
  ClipboardCheck,
  Plus,
  Filter,
  Calendar,
  Award,
  BarChart3,
  Bell,
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle,
  FileCheck,
  Briefcase,
  TrendingUp,
  PieChart,
  Activity,
  RefreshCw,
} from 'lucide-react';
import {
  HRComplianceService,
  type ComplianceTracker,
  type LaborRegister,
  type ComplianceCalendarEvent,
  type StatutoryReturn,
  type License,
  type PolicyViolation,
  type DisciplinaryAction,
  type DiversityMetrics,
  type Grievance,
  type ComplianceAudit,
  type AuditFinding,
  type ComplianceAlert,
  type ComplianceDashboard,
  type ComplianceCertificateRecord,
  type PolicyAcknowledgmentRecord,
  type PoshComplaintRecord,
  type RemediationPlanRecord,
  type StatutoryReportSummary,
} from '@/services/hr-compliance.service';
import { HrComplianceDocsService } from '@/services/hr-compliance-docs.service';
import { currencySign } from '@/lib/currency';

// ============================================================================
// Types
// ============================================================================

type MainTab = 'labor_laws' | 'statutory_returns' | 'licenses' | 'policy' | 'equal_opportunity' | 'audit' | 'reports';
type LaborLawsSubTab = 'tracker' | 'registers' | 'calendar';
type StatutoryReturnsSubTab = 'pf' | 'esi' | 'tds' | 'pt' | 'lwf';
type LicensesSubTab = 'master' | 'renewal' | 'certificates';
type PolicySubTab = 'acknowledgment' | 'violations' | 'disciplinary';
type EqualOpportunitySubTab = 'diversity' | 'eeo_reports' | 'grievance' | 'posh';
type AuditSubTab = 'audits' | 'findings' | 'remediation';
type ReportsSubTab = 'dashboard' | 'statutory' | 'alerts';

// ============================================================================
// Dashboard Component
// ============================================================================

function ComplianceDashboardView({ dashboard }: { dashboard: ComplianceDashboard | null }) {
  if (!dashboard) return <div className="text-center py-3 text-gray-500">Loading dashboard...</div>;

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
        <div className="bg-white rounded-lg p-3 border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Shield className="h-4 w-4 text-blue-700" />
            <span className="text-xl font-semibold text-gray-900">{dashboard.summary.totalCompliances}</span>
          </div>
          <p className="text-sm text-gray-600">Total Compliances</p>
        </div>

        <div className="bg-white rounded-lg p-3 border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <CheckCircle className="h-4 w-4 text-green-700" />
            <span className="text-xl font-semibold text-green-700">{dashboard.summary.compliantCount}</span>
          </div>
          <p className="text-sm text-gray-600">Compliant</p>
        </div>

        <div className="bg-white rounded-lg p-3 border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <XCircle className="h-4 w-4 text-red-700" />
            <span className="text-xl font-semibold text-red-700">{dashboard.summary.nonCompliantCount}</span>
          </div>
          <p className="text-sm text-gray-600">Non-Compliant</p>
        </div>

        <div className="bg-white rounded-lg p-3 border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Clock className="h-4 w-4 text-yellow-700" />
            <span className="text-xl font-semibold text-yellow-700">{dashboard.summary.pendingCount}</span>
          </div>
          <p className="text-sm text-gray-600">Pending</p>
        </div>

        <div className="bg-white rounded-lg p-3 border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <TrendingUp className="h-4 w-4 text-purple-700" />
            <span className="text-xl font-semibold text-gray-900">{dashboard.summary.complianceRate}%</span>
          </div>
          <p className="text-sm text-gray-600">Compliance Rate</p>
        </div>
      </div>

      {/* Alerts Summary */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
        <div className="bg-white rounded-lg p-3 border border-gray-200">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-red-700" />
            <span className="text-base font-semibold text-gray-900">{dashboard.alerts.activeAlerts}</span>
          </div>
          <p className="text-xs text-gray-600">Active Alerts</p>
        </div>
        <div className="bg-white rounded-lg p-3 border border-gray-200">
          <div className="flex items-center gap-2">
            <FileCheck className="h-4 w-4 text-yellow-700" />
            <span className="text-base font-semibold text-gray-900">{dashboard.alerts.licensesExpiringSoon}</span>
          </div>
          <p className="text-xs text-gray-600">Licenses Expiring</p>
        </div>
        <div className="bg-white rounded-lg p-3 border border-gray-200">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-orange-700" />
            <span className="text-base font-semibold text-gray-900">{dashboard.alerts.pendingReturns}</span>
          </div>
          <p className="text-xs text-gray-600">Pending Returns</p>
        </div>
        <div className="bg-white rounded-lg p-3 border border-gray-200">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-blue-700" />
            <span className="text-base font-semibold text-gray-900">{dashboard.alerts.openGrievances}</span>
          </div>
          <p className="text-xs text-gray-600">Open Grievances</p>
        </div>
        <div className="bg-white rounded-lg p-3 border border-gray-200">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-purple-700" />
            <span className="text-base font-semibold text-gray-900">{dashboard.alerts.openAuditFindings}</span>
          </div>
          <p className="text-xs text-gray-600">Open Findings</p>
        </div>
      </div>

      {/* Upcoming Deadlines */}
      {(dashboard.upcomingDeadlines ?? []).length > 0 && (
        <div className="bg-white rounded-lg p-3 border border-gray-200">
          <h3 className="text-sm font-semibold text-gray-900 mb-2">Upcoming Deadlines</h3>
          <div className="space-y-2">
            {(dashboard.upcomingDeadlines ?? []).map((event) => (
              <div key={event.id} className="flex items-center justify-between py-2 border-b border-gray-200 last:border-0">
                <div className="flex items-center gap-3">
                  <Calendar className="h-4 w-4 text-gray-600" />
                  <div>
                    <p className="text-gray-900 text-sm">{event.eventTitle}</p>
                    <p className="text-xs text-gray-500">{event.referenceName}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-sm text-gray-900">{event.eventDate}</p>
                  <span className={`text-xs px-2 py-0.5 rounded ${
                    event.priority === 'high' ? 'bg-red-50 text-red-700' :
                    event.priority === 'medium' ? 'bg-yellow-50 text-yellow-700' :
                    'bg-gray-100 text-gray-700'
                  }`}>
                    {event.priority}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// Shared create-modal primitives (dark theme, matches section palette)
// ============================================================================

function CreateModal({
  title,
  saving,
  error,
  onClose,
  onSave,
  children,
}: {
  title: string;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onSave: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
      <div className="w-full max-w-lg rounded-lg border border-gray-200 bg-white">
        <div className="flex items-center justify-between border-b border-gray-200 px-3 py-2">
          <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
          <button onClick={onClose} className="text-gray-600 hover:text-gray-700">
            <XCircle className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-[65vh] space-y-2 overflow-y-auto px-3 py-2">
          {children}
          {error && <p className="text-sm text-red-700">{error}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-gray-200 px-3 py-2">
          <Button
            variant="ghost"
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button
            onClick={onSave}
            disabled={saving}
          >
            {saving ? 'Saving...' : 'Save'}
          </Button>
        </div>
      </div>
    </div>
  );
}

function ModalField({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-gray-600">{label}</label>
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 w-full placeholder-gray-400 rounded border border-gray-300 px-2 text-sm"
      />
    </div>
  );
}

function ModalSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-gray-600">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function FilterSelect({
  value,
  onChange,
  options,
  label = 'All statuses',
}: {
  value: string;
  onChange: (v: string) => void;
  options: string[];
  label?: string;
}) {
  return (
    <label className="flex items-center gap-2 rounded-lg bg-gray-100 px-3 py-2 text-sm text-gray-700">
      <Filter className="h-4 w-4" />
      <select value={value} onChange={(e) => onChange(e.target.value)} className="bg-transparent text-gray-700">
        <option value="" className="bg-white">{label}</option>
        {options.map((o) => (
          <option key={o} value={o} className="bg-white">{o.replace(/_/g, ' ')}</option>
        ))}
      </select>
    </label>
  );
}

const distinct = (values: (string | undefined)[]) => Array.from(new Set(values.filter((v): v is string => !!v))).sort();

interface ActionField {
  key: string;
  label: string;
  type?: string;
  placeholder?: string;
  options?: { value: string; label: string }[];
  /** Dropdown list of the company that holds the choices, in place of `options`. */
  list?: string;
}

interface ActionSpec {
  title: string;
  fields: ActionField[];
  initial?: Record<string, string>;
  submit: (values: Record<string, string>) => Promise<unknown>;
}

/** A small form that runs one workflow action and shows the backend's message on failure. */
function ActionModal({ spec, onClose, onDone }: { spec: ActionSpec; onClose: () => void; onDone: () => void }) {
  const [values, setValues] = useState<Record<string, string>>(() => {
    const v: Record<string, string> = {};
    for (const f of spec.fields) v[f.key] = spec.initial?.[f.key] ?? (f.options?.[0]?.value ?? '');
    return v;
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await spec.submit(values);
      onDone();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The action failed');
    } finally {
      setSaving(false);
    }
  };
  return (
    <CreateModal title={spec.title} saving={saving} error={error} onClose={onClose} onSave={save}>
      {(spec.fields ?? []).map((f) =>
        f.list ? (
          <label key={f.key} className="block">
            <span className="mb-1 block text-xs font-medium text-gray-600">{f.label}</span>
            <ListSelect
              list={f.list}
              value={values[f.key]}
              onChange={(e) => setValues((now) => ({ ...now, [f.key]: e.target.value }))}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            />
          </label>
        ) : f.options ? (
          <ModalSelect key={f.key} label={f.label} value={values[f.key]} onChange={(v) => setValues({ ...values, [f.key]: v })} options={f.options} />
        ) : (
          <ModalField key={f.key} label={f.label} type={f.type} placeholder={f.placeholder} value={values[f.key]} onChange={(v) => setValues({ ...values, [f.key]: v })} />
        ),
      )}
    </CreateModal>
  );
}

const todayStr = () => new Date().toISOString().slice(0, 10);
const optNum = (v: string) => (v.trim() === '' ? undefined : Number(v));

// ============================================================================
// Labor Laws Section
// ============================================================================

function LaborLawsSection({
  trackers,
  registers,
  calendarEvents,
  subTab,
  onReloadTrackers,
  onReloadRegisters,
  onReloadCalendar,
}: {
  trackers: ComplianceTracker[];
  registers: LaborRegister[];
  calendarEvents: ComplianceCalendarEvent[];
  subTab: LaborLawsSubTab;
  onReloadTrackers: () => void;
  onReloadRegisters: () => void;
  onReloadCalendar: () => void;
}) {
  // --- Add Compliance (tracker) modal ---
  const [showTracker, setShowTracker] = useState(false);
  const [trackerSaving, setTrackerSaving] = useState(false);
  const [trackerError, setTrackerError] = useState<string | null>(null);
  const [trackerForm, setTrackerForm] = useState({ registerName: '', act: '', frequency: '', responsibility: '', nextDue: '' });

  const saveTracker = async () => {
    if (!trackerForm.registerName.trim()) { setTrackerError('Compliance name is required.'); return; }
    setTrackerSaving(true);
    setTrackerError(null);
    try {
      await HrComplianceDocsService.createRegister({
        entryType: 'tracker',
        registerName: trackerForm.registerName,
        act: trackerForm.act || undefined,
        frequency: trackerForm.frequency || undefined,
        responsibility: trackerForm.responsibility || undefined,
        nextDue: trackerForm.nextDue || undefined,
        status: 'pending',
      });
      setShowTracker(false);
      setTrackerForm({ registerName: '', act: '', frequency: '', responsibility: '', nextDue: '' });
      onReloadTrackers();
    } catch (e) {
      setTrackerError('Failed to create compliance entry.');
      console.error('Error creating compliance tracker:', e);
    } finally {
      setTrackerSaving(false);
    }
  };

  // --- Add Register modal ---
  const [showRegister, setShowRegister] = useState(false);
  const [registerSaving, setRegisterSaving] = useState(false);
  const [registerError, setRegisterError] = useState<string | null>(null);
  const [registerForm, setRegisterForm] = useState({ registerName: '', act: '', formNumber: '', format: '', retentionPeriod: '' });

  const saveRegister = async () => {
    if (!registerForm.registerName.trim()) { setRegisterError('Register name is required.'); return; }
    setRegisterSaving(true);
    setRegisterError(null);
    try {
      await HrComplianceDocsService.createRegister({
        entryType: 'register',
        registerName: registerForm.registerName,
        act: registerForm.act || undefined,
        formNumber: registerForm.formNumber || undefined,
        format: registerForm.format || undefined,
        retentionPeriod: registerForm.retentionPeriod || undefined,
        status: 'active',
      });
      setShowRegister(false);
      setRegisterForm({ registerName: '', act: '', formNumber: '', format: '', retentionPeriod: '' });
      onReloadRegisters();
    } catch (e) {
      setRegisterError('Failed to create register.');
      console.error('Error creating labor register:', e);
    } finally {
      setRegisterSaving(false);
    }
  };

  // --- Add Event modal (a dated compliance-return) ---
  const [showEvent, setShowEvent] = useState(false);
  const [eventSaving, setEventSaving] = useState(false);
  const [eventError, setEventError] = useState<string | null>(null);
  const [eventForm, setEventForm] = useState({ returnType: 'pf', establishment: '', dueDate: '', remarks: '' });

  const saveEvent = async () => {
    if (!eventForm.dueDate.trim()) { setEventError('Due date is required.'); return; }
    setEventSaving(true);
    setEventError(null);
    try {
      await HrComplianceDocsService.createReturn({
        returnType: eventForm.returnType,
        establishment: eventForm.establishment || undefined,
        dueDate: eventForm.dueDate,
        remarks: eventForm.remarks || undefined,
        status: 'pending',
      });
      setShowEvent(false);
      setEventForm({ returnType: 'pf', establishment: '', dueDate: '', remarks: '' });
      onReloadCalendar();
    } catch (e) {
      setEventError('Failed to create event.');
      console.error('Error creating compliance event:', e);
    } finally {
      setEventSaving(false);
    }
  };

  const [statusFilter, setStatusFilter] = useState('');
  const [action, setAction] = useState<ActionSpec | null>(null);
  const shownTrackers = trackers.filter((t) => !statusFilter || t.complianceStatus === statusFilter);
  const shownRegisters = registers.filter((r) => !statusFilter || r.status === statusFilter);
  const shownEvents = calendarEvents.filter((e) => !statusFilter || e.priority === statusFilter);
  const actionModal = action && (
    <ActionModal spec={action} onClose={() => setAction(null)} onDone={() => { onReloadTrackers(); onReloadRegisters(); onReloadCalendar(); }} />
  );
  const markDone = (id: string, title: string) =>
    setAction({
      title: `Mark done: ${title}`,
      fields: [{ key: 'completedOn', label: 'Completed on *', type: 'date' }],
      initial: { completedOn: todayStr() },
      submit: (v) => HRComplianceService.completeRegister(id, v.completedOn),
    });

  const getRiskColor = (risk: string) => {
    switch (risk) {
      case 'critical': return 'bg-red-50 text-red-700';
      case 'high': return 'bg-orange-50 text-orange-700';
      case 'medium': return 'bg-yellow-50 text-yellow-700';
      case 'low': return 'bg-green-50 text-green-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'compliant': return 'bg-green-50 text-green-700';
      case 'non_compliant': return 'bg-red-50 text-red-700';
      case 'pending': return 'bg-yellow-50 text-yellow-700';
      case 'partially_compliant': return 'bg-orange-50 text-orange-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  if (subTab === 'tracker') {
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900">Compliance Tracker</h3>
          <div className="flex gap-2">
            <FilterSelect value={statusFilter} onChange={setStatusFilter} options={['compliant', 'pending', 'non_compliant']} />
            <Button
              onClick={() => setShowTracker(true)}
            >
              <Plus />
              Add Compliance
            </Button>
          </div>
        </div>

        {showTracker && (
          <CreateModal
            title="Add Compliance"
            saving={trackerSaving}
            error={trackerError}
            onClose={() => setShowTracker(false)}
            onSave={saveTracker}
          >
            <ModalField label="Compliance Name *" value={trackerForm.registerName} onChange={(v) => setTrackerForm({ ...trackerForm, registerName: v })} />
            <ModalField label="Act" value={trackerForm.act} onChange={(v) => setTrackerForm({ ...trackerForm, act: v })} />
            <ModalField label="Frequency" value={trackerForm.frequency} onChange={(v) => setTrackerForm({ ...trackerForm, frequency: v })} placeholder="monthly, annual..." />
            <ModalField label="Responsibility" value={trackerForm.responsibility} onChange={(v) => setTrackerForm({ ...trackerForm, responsibility: v })} />
            <ModalField label="Next Due" type="date" value={trackerForm.nextDue} onChange={(v) => setTrackerForm({ ...trackerForm, nextDue: v })} />
          </CreateModal>
        )}

        <div className="space-y-2">
          {actionModal}
          {shownTrackers.map((tracker) => (
            <div key={tracker.id} className="bg-white rounded-lg p-3 border border-gray-200">
              <div className="flex items-start justify-between mb-2">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-blue-700 font-mono text-sm">{tracker.trackerCode}</span>
                    <span className={`px-2 py-0.5 rounded text-xs ${getStatusColor(tracker.complianceStatus)}`}>
                      {(tracker.complianceStatus ?? '').replace('_', ' ')}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-xs ${getRiskColor(tracker.riskLevel)}`}>
                      {tracker.riskLevel} risk
                    </span>
                  </div>
                  <h4 className="text-gray-900 font-medium">{tracker.complianceName}</h4>
                  {tracker.description && <p className="text-sm text-gray-600">{tracker.description}</p>}
                </div>
                <div className="text-right">
                  <p className="text-xs text-gray-600">Due Date</p>
                  <p className="text-gray-900 text-sm">{tracker.nextDueDate || 'N/A'}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-2">
                <div>
                  <p className="text-xs text-gray-600">Type</p>
                  <p className="text-sm text-gray-700">{(tracker.complianceType ?? '').replace('_', ' ')}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-600">Act</p>
                  <p className="text-sm text-gray-700">{tracker.actName || 'N/A'}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-600">Frequency</p>
                  <p className="text-sm text-gray-700 capitalize">{(tracker.frequency ?? '').replace('_', ' ')}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-600">Responsible</p>
                  <p className="text-sm text-gray-700">{tracker.responsiblePersonName || 'N/A'}</p>
                </div>
              </div>

              <div className="flex gap-2 pt-3 border-t border-gray-200">
                <button onClick={() => markDone(tracker.id, tracker.complianceName)} className="flex items-center gap-1 text-green-700 hover:text-green-700 text-sm">
                  <CheckCircle className="h-4 w-4" />
                  Mark done
                </button>
              </div>

              {tracker.penaltyAmount && (
                <div className="flex items-center gap-2 text-sm text-red-700">
                  <AlertTriangle className="h-4 w-4" />
                  Penalty: {currencySign()}{(tracker.penaltyAmount ?? 0).toLocaleString()}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (subTab === 'registers') {
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900">Labor Registers</h3>
          <Button
            onClick={() => setShowRegister(true)}
          >
            <Plus />
            Add Register
          </Button>
        </div>

        {showRegister && (
          <CreateModal
            title="Add Register"
            saving={registerSaving}
            error={registerError}
            onClose={() => setShowRegister(false)}
            onSave={saveRegister}
          >
            <ModalField label="Register Name *" value={registerForm.registerName} onChange={(v) => setRegisterForm({ ...registerForm, registerName: v })} />
            <ModalField label="Act" value={registerForm.act} onChange={(v) => setRegisterForm({ ...registerForm, act: v })} />
            <ModalField label="Form Number" value={registerForm.formNumber} onChange={(v) => setRegisterForm({ ...registerForm, formNumber: v })} />
            <ModalField label="Format" value={registerForm.format} onChange={(v) => setRegisterForm({ ...registerForm, format: v })} placeholder="physical, digital..." />
            <ModalField label="Retention Period" value={registerForm.retentionPeriod} onChange={(v) => setRegisterForm({ ...registerForm, retentionPeriod: v })} />
          </CreateModal>
        )}

        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <DataGrid emptyText={null}>
            <thead>
              <tr>
                <th>Code</th>
                <th>Register Name</th>
                <th>Type</th>
                <th>Act Reference</th>
                <th>Form No.</th>
                <th>Mode</th>
                <th>Entries</th>
                <th>Last Entry</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {shownRegisters.map((reg) => (
                <tr key={reg.id} className="hover:bg-gray-750">
                  <td>
                    <span className="text-blue-700 font-mono">{reg.registerCode}</span>
                  </td>
                  <td>
                    <div>
                      <p className="text-gray-900">{reg.registerName}</p>
                      {reg.description && <p className="text-xs text-gray-500">{reg.description}</p>}
                    </div>
                  </td>
                  <td className="text-gray-700 capitalize">{reg.registerType}</td>
                  <td className="text-gray-700">{reg.actReference || '-'}</td>
                  <td className="text-gray-700">{reg.formNumber || '-'}</td>
                  <td className="text-gray-700 capitalize">{reg.maintenanceMode}</td>
                  <td className="text-gray-700">{(reg.totalEntries ?? 0).toLocaleString()}</td>
                  <td className="text-gray-700">{reg.lastEntryDate || '-'}</td>
                  <td>
                    <span className={`px-2 py-1 rounded text-xs ${
                      reg.status === 'active' ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-700'
                    }`}>
                      {reg.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>
    );
  }

  // Calendar view
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-900">Compliance Calendar</h3>
        <div className="flex gap-2">
          <FilterSelect value={statusFilter} onChange={setStatusFilter} options={['critical', 'high', 'medium', 'low']} label="All priorities" />
          <Button
            onClick={() => setShowEvent(true)}
          >
            <Plus />
            Add Event
          </Button>
        </div>
      </div>

      {showEvent && (
        <CreateModal
          title="Add Compliance Event"
          saving={eventSaving}
          error={eventError}
          onClose={() => setShowEvent(false)}
          onSave={saveEvent}
        >
          <ModalSelect
            label="Return Type"
            value={eventForm.returnType}
            onChange={(v) => setEventForm({ ...eventForm, returnType: v })}
            options={[
              { value: 'pf', label: 'PF' },
              { value: 'esi', label: 'ESI' },
              { value: 'tds', label: 'TDS' },
              { value: 'pt', label: 'PT' },
              { value: 'lwf', label: 'LWF' },
            ]}
          />
          <ModalField label="Establishment" value={eventForm.establishment} onChange={(v) => setEventForm({ ...eventForm, establishment: v })} />
          <ModalField label="Due Date *" type="date" value={eventForm.dueDate} onChange={(v) => setEventForm({ ...eventForm, dueDate: v })} />
          <ModalField label="Remarks" value={eventForm.remarks} onChange={(v) => setEventForm({ ...eventForm, remarks: v })} />
        </CreateModal>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        {shownEvents.map((event) => (
          <div key={event.id} className="bg-white rounded-lg p-3 border border-gray-200">
            <div className="flex items-start justify-between mb-2">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-blue-700" />
                <span className={`px-2 py-0.5 rounded text-xs ${
                  event.priority === 'critical' || event.priority === 'high' ? 'bg-red-50 text-red-700' :
                  event.priority === 'medium' ? 'bg-yellow-50 text-yellow-700' :
                  'bg-gray-100 text-gray-700'
                }`}>
                  {event.priority}
                </span>
              </div>
              <span className="text-gray-900 font-medium">{event.eventDate}</span>
            </div>
            <h4 className="text-gray-900 font-medium mb-1">{event.eventTitle}</h4>
            {event.eventDescription && <p className="text-sm text-gray-600 mb-2">{event.eventDescription}</p>}
            <div className="flex items-center justify-between text-xs">
              <span className="text-gray-500">{event.referenceName}</span>
              {event.assignedToName && <span className="text-gray-600">Assigned: {event.assignedToName}</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// Statutory Returns Section
// ============================================================================

function StatutoryReturnsSection({
  returns,
  subTab,
  onReloadReturns,
}: {
  returns: StatutoryReturn[];
  subTab: StatutoryReturnsSubTab;
  onReloadReturns: () => void;
}) {
  const [showReturn, setShowReturn] = useState(false);
  const [returnSaving, setReturnSaving] = useState(false);
  const [returnError, setReturnError] = useState<string | null>(null);
  const [returnForm, setReturnForm] = useState<{ returnType: string; returnPeriod: string; establishment: string; dueDate: string; remarks: string }>({ returnType: subTab, returnPeriod: '', establishment: '', dueDate: '', remarks: '' });

  const saveReturn = async () => {
    if (!returnForm.dueDate.trim()) { setReturnError('Due date is required.'); return; }
    setReturnSaving(true);
    setReturnError(null);
    try {
      await HrComplianceDocsService.createReturn({
        returnType: returnForm.returnType,
        returnPeriod: returnForm.returnPeriod || undefined,
        establishment: returnForm.establishment || undefined,
        dueDate: returnForm.dueDate,
        remarks: returnForm.remarks || undefined,
        status: 'pending',
      });
      setShowReturn(false);
      setReturnForm({ returnType: subTab, returnPeriod: '', establishment: '', dueDate: '', remarks: '' });
      onReloadReturns();
    } catch (e) {
      setReturnError('Failed to create return.');
      console.error('Error creating statutory return:', e);
    } finally {
      setReturnSaving(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'submitted': return 'bg-green-50 text-green-700';
      case 'acknowledged': return 'bg-green-50 text-green-700';
      case 'verified': return 'bg-blue-50 text-blue-700';
      case 'filed': return 'bg-green-50 text-green-700';
      case 'filed_late': return 'bg-orange-50 text-orange-700';
      case 'overdue': return 'bg-red-50 text-red-700';
      case 'pending': return 'bg-yellow-50 text-yellow-700';
      case 'draft': return 'bg-gray-100 text-gray-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  const [statusFilter, setStatusFilter] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [action, setAction] = useState<ActionSpec | null>(null);
  const filteredReturns = returns.filter(r => r.returnType === subTab && (!statusFilter || r.status === statusFilter));
  const fileReturn = (ret: StatutoryReturn) =>
    setAction({
      title: `File ${ret.returnName} ${ret.periodStart}`.trim(),
      fields: [
        { key: 'filingDate', label: 'Filed on *', type: 'date' },
        { key: 'challanNumber', label: 'Challan / TRRN number' },
        { key: 'acknowledgmentNumber', label: 'Acknowledgement number' },
        { key: 'totalPaid', label: 'Amount paid', type: 'number' },
        { key: 'remarks', label: 'Remarks' },
      ],
      initial: { filingDate: todayStr() },
      submit: (v) => HRComplianceService.fileReturn(ret.id, {
        filingDate: v.filingDate,
        challanNumber: v.challanNumber || undefined,
        acknowledgmentNumber: v.acknowledgmentNumber || undefined,
        totalPaid: optNum(v.totalPaid),
        remarks: v.remarks || undefined,
      }),
    });

  const returnTypeLabels: Record<string, string> = {
    pf: 'PF Returns',
    esi: 'ESI Returns',
    tds: 'TDS Returns',
    pt: 'PT Returns',
    lwf: 'LWF Returns',
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-900">{returnTypeLabels[subTab]}</h3>
        <div className="flex gap-2">
          <FilterSelect value={statusFilter} onChange={setStatusFilter} options={['pending', 'overdue', 'filed', 'filed_late']} />
          <Button
            onClick={() => { setReturnForm((f) => ({ ...f, returnType: subTab })); setShowReturn(true); }}
          >
            <Plus />
            New Return
          </Button>
        </div>
      </div>

      {showReturn && (
        <CreateModal
          title="New Return"
          saving={returnSaving}
          error={returnError}
          onClose={() => setShowReturn(false)}
          onSave={saveReturn}
        >
          <ModalSelect
            label="Return Type"
            value={returnForm.returnType}
            onChange={(v) => setReturnForm({ ...returnForm, returnType: v })}
            options={[
              { value: 'pf', label: 'PF' },
              { value: 'esi', label: 'ESI' },
              { value: 'tds', label: 'TDS' },
              { value: 'pt', label: 'PT' },
              { value: 'lwf', label: 'LWF' },
            ]}
          />
          <ModalField label="Return Period" value={returnForm.returnPeriod} onChange={(v) => setReturnForm({ ...returnForm, returnPeriod: v })} placeholder="e.g. Apr 2026" />
          <ModalField label="Establishment" value={returnForm.establishment} onChange={(v) => setReturnForm({ ...returnForm, establishment: v })} />
          <ModalField label="Due Date *" type="date" value={returnForm.dueDate} onChange={(v) => setReturnForm({ ...returnForm, dueDate: v })} />
          <ModalField label="Remarks" value={returnForm.remarks} onChange={(v) => setReturnForm({ ...returnForm, remarks: v })} />
        </CreateModal>
      )}

      <div className="space-y-2">
        {action && <ActionModal spec={action} onClose={() => setAction(null)} onDone={onReloadReturns} />}
        {filteredReturns.length === 0 ? (
          <div className="bg-white rounded-lg p-3 border border-gray-200 text-center text-gray-500">
            No {returnTypeLabels[subTab]} found
          </div>
        ) : (
          filteredReturns.map((ret) => (
            <div key={ret.id} className="bg-white rounded-lg p-3 border border-gray-200">
              <div className="flex items-start justify-between mb-2">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-blue-700 font-mono text-sm">{ret.returnCode}</span>
                    <span className={`px-2 py-0.5 rounded text-xs ${getStatusColor(ret.status)}`}>
                      {ret.status}
                    </span>
                  </div>
                  <h4 className="text-gray-900 font-medium">{ret.returnName}</h4>
                  <p className="text-sm text-gray-600">{ret.formNumber ? `Form: ${ret.formNumber}` : ''} | Period: {ret.periodStart} to {ret.periodEnd}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-gray-600">Filing Due</p>
                  <p className="text-gray-900 font-medium">{ret.filingDueDate}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-2">
                {ret.employeeContribution !== undefined && (
                  <div>
                    <p className="text-xs text-gray-600">Employee Contribution</p>
                    <p className="text-base text-gray-900 font-semibold">{currencySign()}{(ret.employeeContribution ?? 0).toLocaleString()}</p>
                  </div>
                )}
                {ret.employerContribution !== undefined && (
                  <div>
                    <p className="text-xs text-gray-600">Employer Contribution</p>
                    <p className="text-base text-gray-900 font-semibold">{currencySign()}{(ret.employerContribution ?? 0).toLocaleString()}</p>
                  </div>
                )}
                <div>
                  <p className="text-xs text-gray-600">Total Amount</p>
                  <p className="text-base text-gray-900 font-semibold">{currencySign()}{(ret.totalAmount ?? 0).toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-600">Covered Employees</p>
                  <p className="text-base text-gray-900 font-semibold">{ret.coveredEmployees || ret.totalEmployees || '-'}</p>
                </div>
              </div>

              {ret.acknowledgmentNumber && (
                <div className="flex items-center gap-3 text-sm border-t border-gray-200 pt-3">
                  <span className="text-gray-600">Ack No: <span className="text-green-700">{ret.acknowledgmentNumber}</span></span>
                  {ret.challanNumber && <span className="text-gray-600">Challan: <span className="text-blue-700">{ret.challanNumber}</span></span>}
                  {ret.actualFilingDate && <span className="text-gray-600">Filed: {ret.actualFilingDate}</span>}
                </div>
              )}

              <div className="flex gap-2 mt-3 pt-3 border-t border-gray-200">
                <button onClick={() => setOpenId(openId === ret.id ? null : ret.id)} className="text-blue-700 hover:text-blue-700 text-sm">
                  {openId === ret.id ? 'Hide Details' : 'View Details'}
                </button>
                {(ret.status === 'pending' || ret.status === 'overdue' || ret.status === 'draft') && (
                  <button onClick={() => fileReturn(ret)} className="text-green-700 hover:text-green-700 text-sm">File Return</button>
                )}
              </div>
              {openId === ret.id && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-3 text-sm">
                  <div><p className="text-xs text-gray-600">Form</p><p className="text-gray-700">{ret.formNumber || '-'}</p></div>
                  <div><p className="text-xs text-gray-600">Financial year</p><p className="text-gray-700">{ret.fiscalYear || '-'}</p></div>
                  <div><p className="text-xs text-gray-600">Due</p><p className="text-gray-700">{ret.filingDueDate || '-'}</p></div>
                  <div><p className="text-xs text-gray-600">Filed</p><p className="text-gray-700">{ret.actualFilingDate || '-'}</p></div>
                  <div><p className="text-xs text-gray-600">Employee share</p><p className="text-gray-700">{ret.employeeContribution?.toLocaleString() ?? '-'}</p></div>
                  <div><p className="text-xs text-gray-600">Employer share</p><p className="text-gray-700">{ret.employerContribution?.toLocaleString() ?? '-'}</p></div>
                  <div><p className="text-xs text-gray-600">Paid</p><p className="text-gray-700">{ret.amountPaid?.toLocaleString() ?? '-'}</p></div>
                  <div><p className="text-xs text-gray-600">Challan</p><p className="text-gray-700">{ret.challanNumber || '-'}</p></div>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// ============================================================================
// Licenses Section
// ============================================================================

function LicensesSection({
  licenses,
  subTab,
  certificates,
  certLoading,
  certError,
  onReloadCertificates,
  onReloadLicenses,
}: {
  licenses: License[];
  subTab: LicensesSubTab;
  certificates: ComplianceCertificateRecord[];
  certLoading: boolean;
  certError: string | null;
  onReloadCertificates: () => void;
  onReloadLicenses: () => void;
}) {
  const [statusFilter, setStatusFilter] = useState('');
  const [action, setAction] = useState<ActionSpec | null>(null);
  const shownLicenses = licenses.filter((l) => !statusFilter || l.status === statusFilter);
  const actionModal = action && <ActionModal spec={action} onClose={() => setAction(null)} onDone={onReloadLicenses} />;
  const startRenewal = (lic: License) =>
    setAction({
      title: `Start renewal: ${lic.licenseName}`,
      fields: [
        { key: 'applicationNumber', label: 'Application number' },
        { key: 'submissionDeadline', label: 'Submit by', type: 'date' },
        { key: 'renewalCost', label: 'Renewal fee', type: 'number' },
        { key: 'assignedTo', label: 'Handled by' },
      ],
      submit: (v) => HRComplianceService.startLicenceRenewal(lic.id, {
        applicationNumber: v.applicationNumber || undefined,
        submissionDeadline: v.submissionDeadline || undefined,
        renewalCost: optNum(v.renewalCost),
        assignedTo: v.assignedTo || undefined,
      }),
    });
  const completeRenewal = (lic: License) =>
    setAction({
      title: `Renewed: ${lic.licenseName}`,
      fields: [
        { key: 'newExpiryDate', label: 'New expiry date *', type: 'date' },
        { key: 'number', label: 'Licence number (if changed)' },
      ],
      initial: { number: lic.licenseNumber ?? '' },
      submit: (v) => HRComplianceService.completeLicenceRenewal(lic.id, { newExpiryDate: v.newExpiryDate, number: v.number || undefined }),
    });
  const [showLicense, setShowLicense] = useState(false);
  const [licenseSaving, setLicenseSaving] = useState(false);
  const [licenseError, setLicenseError] = useState<string | null>(null);
  const [licenseForm, setLicenseForm] = useState({ name: '', number: '', authority: '', category: '', issueDate: '', expiryDate: '' });

  const saveLicense = async () => {
    if (!licenseForm.name.trim()) { setLicenseError('License name is required.'); return; }
    setLicenseSaving(true);
    setLicenseError(null);
    try {
      await HrComplianceDocsService.createLicense({
        recordType: 'license',
        name: licenseForm.name,
        number: licenseForm.number || undefined,
        authority: licenseForm.authority || undefined,
        category: licenseForm.category || undefined,
        issueDate: licenseForm.issueDate || undefined,
        expiryDate: licenseForm.expiryDate || undefined,
        status: 'active',
      });
      setShowLicense(false);
      setLicenseForm({ name: '', number: '', authority: '', category: '', issueDate: '', expiryDate: '' });
      onReloadLicenses();
    } catch (e) {
      setLicenseError('Failed to create license.');
      console.error('Error creating license:', e);
    } finally {
      setLicenseSaving(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'bg-green-50 text-green-700';
      case 'expired': return 'bg-red-50 text-red-700';
      case 'under_renewal': return 'bg-yellow-50 text-yellow-700';
      case 'suspended': return 'bg-orange-50 text-orange-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  const getRenewalStatusColor = (status?: string) => {
    switch (status) {
      case 'due_soon': return 'bg-yellow-50 text-yellow-700';
      case 'in_progress': return 'bg-blue-50 text-blue-700';
      case 'overdue': return 'bg-red-50 text-red-700';
      case 'not_applicable': return 'bg-gray-100 text-gray-700';
      default: return 'bg-green-50 text-green-700';
    }
  };

  if (subTab === 'master') {
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900">License Master</h3>
          <div className="flex gap-2">
            <FilterSelect value={statusFilter} onChange={setStatusFilter} options={distinct(licenses.map((l) => l.status))} />
            <Button
              onClick={() => setShowLicense(true)}
            >
              <Plus />
              Add License
            </Button>
          </div>
        </div>

        {showLicense && (
          <CreateModal
            title="Add License"
            saving={licenseSaving}
            error={licenseError}
            onClose={() => setShowLicense(false)}
            onSave={saveLicense}
          >
            <ModalField label="License Name *" value={licenseForm.name} onChange={(v) => setLicenseForm({ ...licenseForm, name: v })} />
            <ModalField label="License Number" value={licenseForm.number} onChange={(v) => setLicenseForm({ ...licenseForm, number: v })} />
            <ModalField label="Issuing Authority" value={licenseForm.authority} onChange={(v) => setLicenseForm({ ...licenseForm, authority: v })} />
            <ModalField label="Category" value={licenseForm.category} onChange={(v) => setLicenseForm({ ...licenseForm, category: v })} />
            <ModalField label="Issue Date" type="date" value={licenseForm.issueDate} onChange={(v) => setLicenseForm({ ...licenseForm, issueDate: v })} />
            <ModalField label="Expiry Date" type="date" value={licenseForm.expiryDate} onChange={(v) => setLicenseForm({ ...licenseForm, expiryDate: v })} />
          </CreateModal>
        )}

        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <DataGrid emptyText={null}>
            <thead>
              <tr>
                <th>Code</th>
                <th>License Name</th>
                <th>Type</th>
                <th>Authority</th>
                <th>License No.</th>
                <th>Valid Till</th>
                <th>Status</th>
                <th>Renewal</th>
              </tr>
            </thead>
            <tbody>
              {shownLicenses.map((lic) => (
                <tr key={lic.id} className="hover:bg-gray-750">
                  <td>
                    <span className="text-blue-700 font-mono">{lic.licenseCode}</span>
                  </td>
                  <td>
                    <div>
                      <p className="text-gray-900">{lic.licenseName}</p>
                      {lic.description && <p className="text-xs text-gray-500">{lic.description}</p>}
                    </div>
                  </td>
                  <td className="text-gray-700 capitalize">{(lic.licenseType ?? '').replace('_', ' ')}</td>
                  <td className="text-gray-700">{lic.issuingAuthority}</td>
                  <td className="text-gray-700">{lic.licenseNumber || lic.registrationNumber || '-'}</td>
                  <td className="text-gray-700">{lic.validTo}</td>
                  <td>
                    <span className={`px-2 py-1 rounded text-xs ${getStatusColor(lic.status)}`}>
                      {lic.status}
                    </span>
                  </td>
                  <td>
                    <span className={`px-2 py-1 rounded text-xs ${getRenewalStatusColor(lic.renewalStatus)}`}>
                      {lic.renewalStatus?.replace('_', ' ') || 'N/A'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>
    );
  }

  if (subTab === 'renewal') {
    const renewableLicenses = licenses.filter(l => l.renewalStatus !== 'not_applicable' && l.status !== 'cancelled');
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900">Renewal Tracking</h3>
        </div>

        {actionModal}
        <div className="space-y-2">
          {renewableLicenses.length === 0 && <p className="text-center py-3 text-gray-500">No licences to renew</p>}
          {renewableLicenses.map((lic) => (
            <div key={lic.id} className="bg-white rounded-lg p-3 border border-gray-200">
              <div className="flex items-start justify-between mb-2">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-blue-700 font-mono text-sm">{lic.licenseCode}</span>
                    <span className={`px-2 py-0.5 rounded text-xs ${getRenewalStatusColor(lic.renewalStatus)}`}>
                      {lic.renewalStatus?.replace('_', ' ')}
                    </span>
                  </div>
                  <h4 className="text-gray-900 font-medium">{lic.licenseName}</h4>
                </div>
                <div className="text-right">
                  <p className="text-xs text-gray-600">Expires On</p>
                  <p className="text-gray-900 font-medium">{lic.validTo}</p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 mb-2">
                <div>
                  <p className="text-xs text-gray-600">License Number</p>
                  <p className="text-sm text-gray-700">{lic.licenseNumber || '-'}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-600">Issuing Authority</p>
                  <p className="text-sm text-gray-700">{lic.issuingAuthority}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-600">Renewal Fee</p>
                  <p className="text-sm text-gray-700">{lic.renewalFee ? `${currencySign()}${(lic.renewalFee ?? 0).toLocaleString()}` : 'N/A'}</p>
                </div>
              </div>

              <div className="flex gap-2 pt-3 border-t border-gray-200">
                {lic.renewalStatus === 'in_progress' ? (
                  <button onClick={() => completeRenewal(lic)} className="flex items-center gap-1 text-green-700 hover:text-green-700 text-sm">
                    <CheckCircle className="h-4 w-4" />
                    Record Renewal
                  </button>
                ) : (
                  <button onClick={() => startRenewal(lic)} className="flex items-center gap-1 text-blue-700 hover:text-blue-700 text-sm">
                    <RefreshCw className="h-4 w-4" />
                    Initiate Renewal
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Certificates
  const getCertStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'bg-green-50 text-green-700';
      case 'expired': return 'bg-red-50 text-red-700';
      case 'suspended': return 'bg-orange-50 text-orange-700';
      case 'pending': return 'bg-yellow-50 text-yellow-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-900">Compliance Certificates</h3>
        <Button
          variant="ghost"
          onClick={onReloadCertificates}
        >
          <RefreshCw />
          Refresh
        </Button>
      </div>

      {certLoading ? (
        <div className="bg-white rounded-lg p-3 border border-gray-200 text-center text-gray-500">
          Loading certificates...
        </div>
      ) : certError ? (
        <div className="bg-white rounded-lg p-3 border border-gray-200 text-center text-red-700">
          {certError}
          <div className="mt-3">
            <button onClick={onReloadCertificates} className="text-blue-700 hover:text-blue-700 text-sm">Retry</button>
          </div>
        </div>
      ) : certificates.length === 0 ? (
        <div className="bg-white rounded-lg p-3 border border-gray-200 text-center text-gray-500">
          No compliance certificates recorded yet.
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <DataGrid emptyText={null}>
            <thead>
              <tr>
                <th>Code</th>
                <th>Certificate</th>
                <th>Type</th>
                <th>Authority</th>
                <th>Number</th>
                <th>Valid Till</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {certificates.map((cert) => (
                <tr key={cert.id} className="hover:bg-gray-750">
                  <td>
                    <span className="text-blue-700 font-mono">{cert.certificateCode || '-'}</span>
                  </td>
                  <td>
                    <div>
                      <p className="text-gray-900">{cert.certificateName || '-'}</p>
                      {cert.description && <p className="text-xs text-gray-500">{cert.description}</p>}
                    </div>
                  </td>
                  <td className="text-gray-700 capitalize">{cert.certificateType || '-'}</td>
                  <td className="text-gray-700">{cert.issuingAuthority || '-'}</td>
                  <td className="text-gray-700">{cert.certificateNumber || '-'}</td>
                  <td className="text-gray-700">{cert.validTo || '-'}</td>
                  <td>
                    <span className={`px-2 py-1 rounded text-xs ${getCertStatusColor(cert.status)}`}>
                      {cert.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// Policy Compliance Section
// ============================================================================

function PolicyComplianceSection({
  violations,
  disciplinaryActions,
  subTab,
  acknowledgments,
  ackLoading,
  ackError,
  onReloadAcknowledgments,
  onReloadViolations,
}: {
  violations: PolicyViolation[];
  disciplinaryActions: DisciplinaryAction[];
  subTab: PolicySubTab;
  acknowledgments: PolicyAcknowledgmentRecord[];
  ackLoading: boolean;
  ackError: string | null;
  onReloadAcknowledgments: () => void;
  onReloadViolations: () => void;
}) {
  const [statusFilter, setStatusFilter] = useState('');
  const [action, setAction] = useState<ActionSpec | null>(null);
  const shownViolations = violations.filter((v) => !statusFilter || v.status === statusFilter);
  const openViolations = violations.filter((v) => ['open', 'under_investigation', 'investigating'].includes(v.status));
  const actionModal = action && <ActionModal spec={action} onClose={() => setAction(null)} onDone={onReloadViolations} />;
  const ACTIONS = [
    { value: 'verbal_warning', label: 'Verbal warning' },
    { value: 'written_warning', label: 'Written warning' },
    { value: 'final_warning', label: 'Final warning' },
    { value: 'counselling', label: 'Counselling' },
    { value: 'suspension', label: 'Suspension' },
    { value: 'termination', label: 'Termination' },
  ];
  const actionFields: ActionField[] = [
    { key: 'actionType', label: 'Action *', options: ACTIONS },
    { key: 'justification', label: 'Justification *' },
    { key: 'suspensionStartDate', label: 'Suspension from (suspension only)', type: 'date' },
    { key: 'suspensionEndDate', label: 'Suspension to (suspension only)', type: 'date' },
  ];
  const actionBody = (v: Record<string, string>) => ({
    actionType: v.actionType,
    justification: v.justification,
    suspensionStartDate: v.suspensionStartDate || undefined,
    suspensionEndDate: v.suspensionEndDate || undefined,
  });
  const reportViolation = () =>
    setAction({
      title: 'Report Violation',
      fields: [
        { key: 'employeeName', label: 'Employee *' },
        { key: 'department', label: 'Department' },
        { key: 'policyName', label: 'Policy *' },
        { key: 'violationType', label: 'What happened *' },
        { key: 'severity', label: 'Severity', list: 'hr_violation_severity' },
        { key: 'violationDate', label: 'Date *', type: 'date' },
        { key: 'description', label: 'Details' },
        { key: 'reportedBy', label: 'Reported by' },
      ],
      initial: { violationDate: todayStr() },
      submit: async (v) => {
        if (!v.employeeName.trim() || !v.policyName.trim() || !v.violationType.trim()) throw new Error('Employee, policy and what happened are required');
        if (v.violationDate > todayStr()) throw new Error('The violation date cannot be in the future');
        return HRComplianceService.reportViolation({ ...v, department: v.department || undefined, description: v.description || undefined, reportedBy: v.reportedBy || undefined });
      },
    });
  const takeAction = (vio: PolicyViolation) =>
    setAction({
      title: `Action on ${vio.employeeName}: ${vio.policyName}`,
      fields: actionFields,
      submit: (v) => HRComplianceService.takeViolationAction(vio.id, actionBody(v)),
    });
  const dismiss = (vio: PolicyViolation) =>
    setAction({
      title: `Dismiss report on ${vio.employeeName}`,
      fields: [{ key: 'reason', label: 'Why is it dismissed? *' }],
      submit: (v) => HRComplianceService.dismissViolation(vio.id, v.reason),
    });
  const initiateAction = () =>
    setAction({
      title: 'Initiate Disciplinary Action',
      fields: [
        { key: 'violationId', label: 'Open violation *', options: openViolations.map((v) => ({ value: v.id, label: `${v.employeeName} - ${v.policyName} (${v.violationDate})` })) },
        ...actionFields,
      ],
      submit: (v) => {
        if (!v.violationId) throw new Error('Report the violation first; an action is taken on an open violation');
        return HRComplianceService.takeViolationAction(v.violationId, actionBody(v));
      },
    });
  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical': return 'bg-red-50 text-red-700';
      case 'high': return 'bg-orange-50 text-orange-700';
      case 'medium': return 'bg-yellow-50 text-yellow-700';
      case 'low': return 'bg-green-50 text-green-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  if (subTab === 'acknowledgment') {
    const ackStatusColor = (status: string) => {
      switch (status) {
        case 'acknowledged': return 'bg-green-50 text-green-700';
        case 'pending': return 'bg-yellow-50 text-yellow-700';
        case 'overdue': return 'bg-red-50 text-red-700';
        default: return 'bg-gray-100 text-gray-700';
      }
    };
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900">Policy Acknowledgment</h3>
          <Button
            variant="ghost"
            onClick={onReloadAcknowledgments}
          >
            <RefreshCw />
            Refresh
          </Button>
        </div>

        {ackLoading ? (
          <div className="bg-white rounded-lg p-3 border border-gray-200 text-center text-gray-500">
            Loading acknowledgments...
          </div>
        ) : ackError ? (
          <div className="bg-white rounded-lg p-3 border border-gray-200 text-center text-red-700">
            {ackError}
            <div className="mt-3">
              <button onClick={onReloadAcknowledgments} className="text-blue-700 hover:text-blue-700 text-sm">Retry</button>
            </div>
          </div>
        ) : acknowledgments.length === 0 ? (
          <div className="bg-white rounded-lg p-3 border border-gray-200 text-center text-gray-500">
            No policy acknowledgments recorded yet.
          </div>
        ) : (
          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <DataGrid emptyText={null}>
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Policy</th>
                  <th>Version</th>
                  <th>Assigned</th>
                  <th>Due</th>
                  <th>Acknowledged</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {acknowledgments.map((ack) => (
                  <tr key={ack.id} className="hover:bg-gray-750">
                    <td>
                      <div>
                        <p className="text-gray-900">{ack.employeeName || '-'}</p>
                        {ack.department && <p className="text-xs text-gray-500">{ack.department}</p>}
                      </div>
                    </td>
                    <td className="text-gray-700">{ack.policyName || '-'}</td>
                    <td className="text-gray-700">{ack.policyVersion || '-'}</td>
                    <td className="text-gray-700">{ack.assignedDate || '-'}</td>
                    <td className="text-gray-700">{ack.dueDate || '-'}</td>
                    <td className="text-gray-700">{ack.acknowledgmentDate || '-'}</td>
                    <td>
                      <span className={`px-2 py-1 rounded text-xs ${ackStatusColor(ack.status)}`}>
                        {ack.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>
        )}
      </div>
    );
  }

  if (subTab === 'violations') {
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900">Policy Violations</h3>
          <div className="flex gap-2">
            <FilterSelect value={statusFilter} onChange={setStatusFilter} options={distinct(violations.map((v) => v.status))} />
            <Button onClick={reportViolation}>
              <Plus />
              Report Violation
            </Button>
          </div>
        </div>

        <div className="space-y-2">
          {actionModal}
          {shownViolations.length === 0 && <p className="text-center py-3 text-gray-500">No violations reported</p>}
          {shownViolations.map((violation) => (
            <div key={violation.id} className="bg-white rounded-lg p-3 border border-gray-200">
              <div className="flex items-start justify-between mb-2">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-blue-700 font-mono text-sm">{violation.violationCode}</span>
                    <span className={`px-2 py-0.5 rounded text-xs ${getSeverityColor(violation.severity)}`}>
                      {violation.severity}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-xs ${
                      violation.status === 'action_taken' ? 'bg-green-50 text-green-700' :
                      violation.status === 'investigating' ? 'bg-yellow-50 text-yellow-700' :
                      'bg-gray-100 text-gray-700'
                    }`}>
                      {(violation.status ?? '').replace('_', ' ')}
                    </span>
                  </div>
                  <h4 className="text-gray-900 font-medium">{violation.policyName}</h4>
                  <p className="text-sm text-gray-600">{violation.description}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-gray-600">Violation Date</p>
                  <p className="text-gray-900 text-sm">{violation.violationDate}</p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 mb-2">
                <div>
                  <p className="text-xs text-gray-600">Employee</p>
                  <p className="text-sm text-gray-700">{violation.employeeName} ({violation.employeeCode})</p>
                </div>
                <div>
                  <p className="text-xs text-gray-600">Department</p>
                  <p className="text-sm text-gray-700">{violation.department || '-'}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-600">Reported By</p>
                  <p className="text-sm text-gray-700">{violation.isAnonymous ? 'Anonymous' : violation.reportedByName}</p>
                </div>
              </div>

              {violation.actionTaken && (
                <div className="flex items-center gap-2 text-sm text-green-700 pt-3 border-t border-gray-200">
                  <CheckCircle className="h-4 w-4" />
                  Action: {(violation.actionTaken ?? '').replace(/_/g, ' ')}
                </div>
              )}
              {['open', 'under_investigation', 'investigating'].includes(violation.status) && (
                <div className="flex gap-3 pt-3 border-t border-gray-200">
                  <button onClick={() => takeAction(violation)} className="text-orange-700 hover:text-orange-700 text-sm">Take Action</button>
                  <button onClick={() => dismiss(violation)} className="text-gray-600 hover:text-gray-700 text-sm">Dismiss</button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Disciplinary Actions
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-900">Disciplinary Actions</h3>
        <Button onClick={initiateAction}>
          <Plus />
          Initiate Action
        </Button>
      </div>

      <div className="space-y-2">
        {actionModal}
        {disciplinaryActions.length === 0 && <p className="text-center py-3 text-gray-500">No disciplinary actions</p>}
        {disciplinaryActions.map((action) => (
          <div key={action.id} className="bg-white rounded-lg p-3 border border-gray-200">
            <div className="flex items-start justify-between mb-2">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-blue-700 font-mono text-sm">{action.actionCode}</span>
                  <span className={`px-2 py-0.5 rounded text-xs ${getSeverityColor(action.actionSeverity)}`}>
                    {action.actionSeverity}
                  </span>
                  <span className={`px-2 py-0.5 rounded text-xs ${
                    action.status === 'completed' ? 'bg-green-50 text-green-700' :
                    action.status === 'in_progress' ? 'bg-yellow-50 text-yellow-700' :
                    'bg-gray-100 text-gray-700'
                  }`}>
                    {action.status}
                  </span>
                </div>
                <h4 className="text-gray-900 font-medium">{action.employeeName} ({action.employeeCode})</h4>
                <p className="text-sm text-gray-600">{action.reason}</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-gray-600">Initiated</p>
                <p className="text-gray-900 text-sm">{action.initiationDate}</p>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2 mb-2">
              <div>
                <p className="text-xs text-gray-600">Action Type</p>
                <p className="text-sm text-gray-700 capitalize">{(action.actionType ?? '').replace('_', ' ')}</p>
              </div>
              <div>
                <p className="text-xs text-gray-600">Department</p>
                <p className="text-sm text-gray-700">{action.department || '-'}</p>
              </div>
              <div>
                <p className="text-xs text-gray-600">Showcause Issued</p>
                <p className="text-sm text-gray-700">{action.showcauseIssued ? 'Yes' : 'No'}</p>
              </div>
              <div>
                <p className="text-xs text-gray-600">Hearing Conducted</p>
                <p className="text-sm text-gray-700">{action.hearingConducted ? 'Yes' : 'No'}</p>
              </div>
            </div>

            {action.decision && (
              <div className="text-sm text-gray-700 pt-3 border-t border-gray-200">
                <span className="text-gray-600">Decision:</span> {action.decision}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// Equal Opportunity Section
// ============================================================================

function EqualOpportunitySection({
  diversityMetrics,
  grievances,
  subTab,
  poshComplaints,
  poshLoading,
  poshError,
  onReloadPosh,
  onReloadGrievances,
}: {
  diversityMetrics: DiversityMetrics[];
  grievances: Grievance[];
  subTab: EqualOpportunitySubTab;
  poshComplaints: PoshComplaintRecord[];
  poshLoading: boolean;
  poshError: string | null;
  onReloadPosh: () => void;
  onReloadGrievances: () => void;
}) {
  const [action, setAction] = useState<ActionSpec | null>(null);
  const actionModal = action && <ActionModal spec={action} onClose={() => setAction(null)} onDone={onReloadGrievances} />;
  const fileGrievance = () =>
    setAction({
      title: 'File Grievance',
      fields: [
        { key: 'employeeName', label: 'Employee *' },
        { key: 'department', label: 'Department' },
        { key: 'category', label: 'Category *', list: 'hr_case_grievance_category' },
        { key: 'priority', label: 'Priority', list: 'priority' },
        { key: 'description', label: 'Grievance *' },
        { key: 'isAnonymous', label: 'Keep the name confidential', options: [{ value: 'no', label: 'No' }, { value: 'yes', label: 'Yes' }] },
      ],
      submit: (v) => {
        if (!v.employeeName.trim() || !v.description.trim()) throw new Error('Employee and grievance are required');
        return HRComplianceService.fileGrievance({
          employeeName: v.employeeName,
          department: v.department || undefined,
          category: v.category,
          priority: v.priority,
          description: v.description,
          isAnonymous: v.isAnonymous === 'yes',
        });
      },
    });
  const acknowledge = (g: Grievance) =>
    setAction({
      title: `Acknowledge ${g.grievanceCode}`,
      fields: [{ key: 'assignedTo', label: 'Investigated by *' }],
      submit: (v) => HRComplianceService.acknowledgeGrievance(g.id, v.assignedTo),
    });
  const resolve = (g: Grievance) =>
    setAction({
      title: `Resolve ${g.grievanceCode}`,
      fields: [{ key: 'resolution', label: 'Resolution *' }],
      submit: (v) => HRComplianceService.resolveGrievance(g.id, v.resolution),
    });
  if (subTab === 'diversity') {
    const metrics = diversityMetrics[0];
    if (!metrics) {
      return (
        <div className="bg-white rounded-lg p-3 border border-gray-200 text-center text-gray-500">
          No diversity metrics available
        </div>
      );
    }

    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900">Diversity Metrics</h3>
          <span className="text-sm text-gray-600">{metrics.periodStart} to {metrics.periodEnd}</span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <div className="bg-white rounded-lg p-3 border border-gray-200">
            <p className="text-sm text-gray-600 mb-1">Total Employees</p>
            <p className="text-xl font-semibold text-gray-900">{metrics.totalEmployees}</p>
          </div>
          <div className="bg-white rounded-lg p-3 border border-gray-200">
            <p className="text-sm text-gray-600 mb-1">Gender Diversity</p>
            <p className="text-xl font-semibold text-gray-900">{metrics.genderDiversityPercent?.toFixed(1)}%</p>
          </div>
          <div className="bg-white rounded-lg p-3 border border-gray-200">
            <p className="text-sm text-gray-600 mb-1">PWD Inclusion</p>
            <p className="text-xl font-semibold text-gray-900">{metrics.pwdPercent != null ? `${Number(metrics.pwdPercent ?? 0).toFixed(1)}%` : "Not recorded"}</p>
          </div>
          <div className="bg-white rounded-lg p-3 border border-gray-200">
            <p className="text-sm text-gray-600 mb-1">Pay Gap</p>
            <p className="text-xl font-semibold text-yellow-700">{metrics.payGapPercent != null ? `${Number(metrics.payGapPercent ?? 0).toFixed(1)}%` : "Not recorded"}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          <div className="bg-white rounded-lg p-3 border border-gray-200">
            <h4 className="text-gray-900 font-medium mb-2">Gender Distribution</h4>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-gray-600">Male</span>
                <div className="flex items-center gap-2">
                  <div className="w-32 h-2 bg-gray-100 rounded-full">
                    <div className="h-full bg-blue-500 rounded-full" style={{ width: `${(metrics.maleCount / (metrics.totalEmployees || 1)) * 100}%` }} />
                  </div>
                  <span className="text-gray-900 w-12 text-right">{metrics.maleCount}</span>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-600">Female</span>
                <div className="flex items-center gap-2">
                  <div className="w-32 h-2 bg-gray-100 rounded-full">
                    <div className="h-full bg-pink-500 rounded-full" style={{ width: `${(metrics.femaleCount / (metrics.totalEmployees || 1)) * 100}%` }} />
                  </div>
                  <span className="text-gray-900 w-12 text-right">{metrics.femaleCount}</span>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-600">Other</span>
                <div className="flex items-center gap-2">
                  <div className="w-32 h-2 bg-gray-100 rounded-full">
                    <div className="h-full bg-purple-500 rounded-full" style={{ width: `${(metrics.otherGenderCount / (metrics.totalEmployees || 1)) * 100}%` }} />
                  </div>
                  <span className="text-gray-900 w-12 text-right">{metrics.otherGenderCount}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg p-3 border border-gray-200">
            <h4 className="text-gray-900 font-medium mb-2">Age Distribution</h4>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-gray-600">Under 25</span>
                <span className="text-gray-900">{metrics.ageUnder25}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-600">25-34</span>
                <span className="text-gray-900">{metrics.age25to34}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-600">35-44</span>
                <span className="text-gray-900">{metrics.age35to44}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-600">45-54</span>
                <span className="text-gray-900">{metrics.age45to54}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-600">55+</span>
                <span className="text-gray-900">{metrics.age55plus}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (subTab === 'grievance') {
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900">Grievance Redressal</h3>
          <Button onClick={fileGrievance}>
            <Plus />
            File Grievance
          </Button>
        </div>

        <div className="space-y-2">
          {actionModal}
          {grievances.length === 0 && <p className="text-center py-3 text-gray-500">No grievances filed</p>}
          {grievances.map((grievance) => (
            <div key={grievance.id} className="bg-white rounded-lg p-3 border border-gray-200">
              <div className="flex items-start justify-between mb-2">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-blue-700 font-mono text-sm">{grievance.grievanceCode}</span>
                    <span className={`px-2 py-0.5 rounded text-xs ${
                      grievance.priority === 'high' || grievance.priority === 'critical' ? 'bg-red-50 text-red-700' :
                      grievance.priority === 'medium' ? 'bg-yellow-50 text-yellow-700' :
                      'bg-gray-100 text-gray-700'
                    }`}>
                      {grievance.priority}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-xs ${
                      grievance.status === 'resolved' ? 'bg-green-50 text-green-700' :
                      grievance.status === 'acknowledged' ? 'bg-yellow-50 text-yellow-700' :
                      grievance.status === 'under_review' ? 'bg-blue-50 text-blue-700' :
                      'bg-gray-100 text-gray-700'
                    }`}>
                      {(grievance.status ?? '').replace('_', ' ')}
                    </span>
                  </div>
                  <h4 className="text-gray-900 font-medium">{grievance.subject}</h4>
                  <p className="text-sm text-gray-600">{grievance.description}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-gray-600">Filed On</p>
                  <p className="text-gray-900 text-sm">{grievance.filingDate}</p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 mb-2">
                <div>
                  <p className="text-xs text-gray-600">Complainant</p>
                  <p className="text-sm text-gray-700">{grievance.isAnonymous ? 'Anonymous' : grievance.complainantName}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-600">Type</p>
                  <p className="text-sm text-gray-700 capitalize">{grievance.grievanceType}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-600">Assigned To</p>
                  <p className="text-sm text-gray-700">{grievance.assignedToName || 'Not assigned'}</p>
                </div>
              </div>
              {grievance.resolution && (
                <p className="text-sm text-green-700 pt-3 border-t border-gray-200">Resolved {grievance.resolutionDate}: {grievance.resolution}</p>
              )}
              {grievance.status === 'filed' && (
                <div className="pt-3 border-t border-gray-200">
                  <button onClick={() => acknowledge(grievance)} className="text-blue-700 hover:text-blue-700 text-sm">Acknowledge</button>
                </div>
              )}
              {['acknowledged', 'in_progress'].includes(grievance.status) && (
                <div className="pt-3 border-t border-gray-200">
                  <button onClick={() => resolve(grievance)} className="text-green-700 hover:text-green-700 text-sm">Resolve</button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (subTab === 'posh') {
    const poshStatusColor = (status: string) => {
      switch (status) {
        case 'resolved': return 'bg-green-50 text-green-700';
        case 'closed': return 'bg-green-50 text-green-700';
        case 'under_inquiry': return 'bg-yellow-50 text-yellow-700';
        case 'registered': return 'bg-blue-50 text-blue-700';
        default: return 'bg-gray-100 text-gray-700';
      }
    };
    const poshSeverityColor = (severity?: string) => {
      switch (severity) {
        case 'high': return 'bg-red-50 text-red-700';
        case 'normal': return 'bg-yellow-50 text-yellow-700';
        case 'low': return 'bg-green-50 text-green-700';
        default: return 'bg-gray-100 text-gray-700';
      }
    };
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900">POSH Compliance</h3>
          <Button
            variant="ghost"
            onClick={onReloadPosh}
          >
            <RefreshCw />
            Refresh
          </Button>
        </div>

        {poshLoading ? (
          <div className="bg-white rounded-lg p-3 border border-gray-200 text-center text-gray-500">
            Loading complaints...
          </div>
        ) : poshError ? (
          <div className="bg-white rounded-lg p-3 border border-gray-200 text-center text-red-700">
            {poshError}
            <div className="mt-3">
              <button onClick={onReloadPosh} className="text-blue-700 hover:text-blue-700 text-sm">Retry</button>
            </div>
          </div>
        ) : poshComplaints.length === 0 ? (
          <div className="bg-white rounded-lg p-3 border border-gray-200 text-center text-gray-500">
            No POSH complaints registered yet.
          </div>
        ) : (
          <div className="space-y-2">
            {poshComplaints.map((c) => (
              <div key={c.id} className="bg-white rounded-lg p-3 border border-gray-200">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-blue-700 font-mono text-sm">{c.complaintCode || c.id.slice(0, 8)}</span>
                      <span className={`px-2 py-0.5 rounded text-xs ${poshSeverityColor(c.severity)}`}>
                        {c.severity || 'normal'}
                      </span>
                      <span className={`px-2 py-0.5 rounded text-xs ${poshStatusColor(c.status)}`}>
                        {(c.status ?? '').replace('_', ' ')}
                      </span>
                    </div>
                    <h4 className="text-gray-900 font-medium">{c.subject || 'POSH Complaint'}</h4>
                    {c.description && <p className="text-sm text-gray-600">{c.description}</p>}
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-gray-600">Filed On</p>
                    <p className="text-gray-900 text-sm">{c.filingDate || '-'}</p>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <p className="text-xs text-gray-600">Complainant</p>
                    <p className="text-sm text-gray-700">{c.isAnonymous ? 'Anonymous' : c.complainantName || '-'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-600">Assigned To</p>
                    <p className="text-sm text-gray-700">{c.assignedToName || 'Not assigned'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-600">Incident Date</p>
                    <p className="text-sm text-gray-700">{c.incidentDate || '-'}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // EEO Reports — no backend diversity/EEO data model exists yet, so we keep
  // this section honest rather than fabricating aggregates.
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-900">EEO Reports</h3>
      </div>

      <div className="bg-white rounded-lg p-3 border border-gray-200 text-center text-gray-500">
        No EEO report data available. EEO reporting requires a diversity data
        source that is not yet configured for this workspace.
      </div>
    </div>
  );
}

// ============================================================================
// Audit Section
// ============================================================================

function AuditSection({
  audits,
  findings,
  subTab,
  remediationPlans,
  remediationLoading,
  remediationError,
  onReloadRemediation,
  onReloadAudits,
}: {
  audits: ComplianceAudit[];
  findings: AuditFinding[];
  subTab: AuditSubTab;
  remediationPlans: RemediationPlanRecord[];
  remediationLoading: boolean;
  remediationError: string | null;
  onReloadRemediation: () => void;
  onReloadAudits: () => void;
}) {
  const [findingFilter, setFindingFilter] = useState('');
  const [action, setAction] = useState<ActionSpec | null>(null);
  const shownFindings = findings.filter((f) => !findingFilter || f.status === findingFilter);
  const completeAudit = (audit: ComplianceAudit) =>
    setAction({
      title: `Complete ${audit.auditName}`,
      fields: [
        { key: 'findings', label: 'Findings *', type: 'number' },
        { key: 'criticalFindings', label: 'Of which critical *', type: 'number' },
        { key: 'complianceScore', label: 'Compliance score % *', type: 'number' },
        { key: 'nextAuditDue', label: 'Next audit due', type: 'date' },
      ],
      initial: { findings: '0', criticalFindings: '0' },
      submit: (v) => HRComplianceService.completeAudit(audit.id, {
        findings: Number(v.findings || 0),
        criticalFindings: Number(v.criticalFindings || 0),
        complianceScore: Number(v.complianceScore),
        nextAuditDue: v.nextAuditDue || undefined,
      }),
    });
  const [showAudit, setShowAudit] = useState(false);
  const [auditSaving, setAuditSaving] = useState(false);
  const [auditFormError, setAuditFormError] = useState<string | null>(null);
  const [auditForm, setAuditForm] = useState({ title: '', auditType: '', auditor: '', scheduledDate: '' });

  const saveAudit = async () => {
    if (!auditForm.title.trim()) { setAuditFormError('Audit title is required.'); return; }
    setAuditSaving(true);
    setAuditFormError(null);
    try {
      await HrComplianceDocsService.createAudit({
        title: auditForm.title,
        auditType: auditForm.auditType || undefined,
        auditor: auditForm.auditor || undefined,
        scheduledDate: auditForm.scheduledDate || undefined,
        status: 'planned',
      });
      setShowAudit(false);
      setAuditForm({ title: '', auditType: '', auditor: '', scheduledDate: '' });
      onReloadAudits();
    } catch (e) {
      setAuditFormError('Failed to schedule audit.');
      console.error('Error scheduling audit:', e);
    } finally {
      setAuditSaving(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'bg-green-50 text-green-700';
      case 'in_progress': return 'bg-blue-50 text-blue-700';
      case 'planned': return 'bg-yellow-50 text-yellow-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical': return 'bg-red-50 text-red-700';
      case 'major': return 'bg-orange-50 text-orange-700';
      case 'minor': return 'bg-yellow-50 text-yellow-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  if (subTab === 'audits') {
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900">Compliance Audits</h3>
          <Button
            onClick={() => setShowAudit(true)}
          >
            <Plus />
            Schedule Audit
          </Button>
        </div>

        {showAudit && (
          <CreateModal
            title="Schedule Audit"
            saving={auditSaving}
            error={auditFormError}
            onClose={() => setShowAudit(false)}
            onSave={saveAudit}
          >
            <ModalField label="Audit Title *" value={auditForm.title} onChange={(v) => setAuditForm({ ...auditForm, title: v })} />
            <ModalField label="Audit Type" value={auditForm.auditType} onChange={(v) => setAuditForm({ ...auditForm, auditType: v })} placeholder="internal, external..." />
            <ModalField label="Auditor" value={auditForm.auditor} onChange={(v) => setAuditForm({ ...auditForm, auditor: v })} />
            <ModalField label="Scheduled Date" type="date" value={auditForm.scheduledDate} onChange={(v) => setAuditForm({ ...auditForm, scheduledDate: v })} />
          </CreateModal>
        )}

        <div className="space-y-2">
          {action && <ActionModal spec={action} onClose={() => setAction(null)} onDone={onReloadAudits} />}
          {audits.length === 0 && <p className="text-center py-3 text-gray-500">No audits scheduled</p>}
          {audits.map((audit) => (
            <div key={audit.id} className="bg-white rounded-lg p-3 border border-gray-200">
              <div className="flex items-start justify-between mb-2">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-blue-700 font-mono text-sm">{audit.auditCode}</span>
                    <span className={`px-2 py-0.5 rounded text-xs ${getStatusColor(audit.status)}`}>
                      {(audit.status ?? '').replace('_', ' ')}
                    </span>
                    {audit.auditRating && (
                      <span className={`px-2 py-0.5 rounded text-xs ${
                        audit.auditRating === 'good' ? 'bg-green-50 text-green-700' :
                        audit.auditRating === 'satisfactory' ? 'bg-yellow-50 text-yellow-700' :
                        'bg-red-50 text-red-700'
                      }`}>
                        {audit.auditRating}
                      </span>
                    )}
                  </div>
                  <h4 className="text-gray-900 font-medium">{audit.auditName}</h4>
                  {audit.description && <p className="text-sm text-gray-600">{audit.description}</p>}
                </div>
                <div className="text-right">
                  {audit.auditScore && (
                    <p className="text-xl font-semibold text-gray-900">{audit.auditScore}%</p>
                  )}
                  <p className="text-xs text-gray-600">Score</p>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-2">
                <div>
                  <p className="text-xs text-gray-600">Period</p>
                  <p className="text-sm text-gray-700">{audit.periodStart} - {audit.periodEnd}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-600">Auditor</p>
                  <p className="text-sm text-gray-700">{audit.auditorName}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-600">Total Checkpoints</p>
                  <p className="text-sm text-gray-700">{audit.totalCheckpoints}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-600">Compliant</p>
                  <p className="text-sm text-green-700">{audit.compliantCount} / {audit.totalCheckpoints}</p>
                </div>
              </div>

              <div className="flex items-center gap-3 text-sm pt-3 border-t border-gray-200">
                <span className="text-red-700">{audit.criticalFindings} Critical</span>
                <span className="text-orange-700">{audit.majorFindings} Major</span>
                <span className="text-yellow-700">{audit.minorFindings} Minor</span>
                {audit.auditScore !== undefined && <span className="text-gray-700">Score {audit.auditScore}%</span>}
                {audit.status !== 'completed' && (
                  <button onClick={() => completeAudit(audit)} className="ml-auto text-green-700 hover:text-green-700">Complete Audit</button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (subTab === 'findings') {
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900">Audit Findings</h3>
          <div className="flex gap-2">
            <FilterSelect value={findingFilter} onChange={setFindingFilter} options={distinct(findings.map((f) => f.status))} />
          </div>
        </div>

        <div className="space-y-2">
          {shownFindings.length === 0 && <p className="text-center py-3 text-gray-500">No findings; findings are tracked as remediation plans</p>}
          {shownFindings.map((finding) => (
            <div key={finding.id} className="bg-white rounded-lg p-3 border border-gray-200">
              <div className="flex items-start justify-between mb-2">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-blue-700 font-mono text-sm">{finding.findingCode}</span>
                    <span className={`px-2 py-0.5 rounded text-xs ${getSeverityColor(finding.severity)}`}>
                      {finding.severity}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-xs ${
                      finding.status === 'closed' ? 'bg-green-50 text-green-700' :
                      finding.status === 'in_progress' ? 'bg-blue-50 text-blue-700' :
                      'bg-yellow-50 text-yellow-700'
                    }`}>
                      {(finding.status ?? '').replace('_', ' ')}
                    </span>
                  </div>
                  <h4 className="text-gray-900 font-medium">{finding.findingTitle}</h4>
                  <p className="text-sm text-gray-600">{finding.findingDescription}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-gray-600">Target Closure</p>
                  <p className="text-gray-900 text-sm">{finding.targetClosureDate || 'Not set'}</p>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2">
                <div>
                  <p className="text-xs text-gray-600">Audit</p>
                  <p className="text-sm text-gray-700">{finding.auditName}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-600">Area Affected</p>
                  <p className="text-sm text-gray-700">{finding.areaAffected || '-'}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-600">Responsible</p>
                  <p className="text-sm text-gray-700">{finding.responsiblePersonName || '-'}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-600">Risk Level</p>
                  <p className="text-sm text-gray-700 capitalize">{finding.riskLevel || '-'}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Remediation Plans
  const remediationStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'bg-green-50 text-green-700';
      case 'verified': return 'bg-green-50 text-green-700';
      case 'in_progress': return 'bg-blue-50 text-blue-700';
      case 'overdue': return 'bg-red-50 text-red-700';
      case 'open': return 'bg-yellow-50 text-yellow-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-900">Remediation Plans</h3>
        <Button
          variant="ghost"
          onClick={onReloadRemediation}
        >
          <RefreshCw />
          Refresh
        </Button>
      </div>

      {remediationLoading ? (
        <div className="bg-white rounded-lg p-3 border border-gray-200 text-center text-gray-500">
          Loading remediation plans...
        </div>
      ) : remediationError ? (
        <div className="bg-white rounded-lg p-3 border border-gray-200 text-center text-red-700">
          {remediationError}
          <div className="mt-3">
            <button onClick={onReloadRemediation} className="text-blue-700 hover:text-blue-700 text-sm">Retry</button>
          </div>
        </div>
      ) : remediationPlans.length === 0 ? (
        <div className="bg-white rounded-lg p-3 border border-gray-200 text-center text-gray-500">
          No remediation plans recorded yet.
        </div>
      ) : (
        <div className="space-y-2">
          {remediationPlans.map((plan) => (
            <div key={plan.id} className="bg-white rounded-lg p-3 border border-gray-200">
              <div className="flex items-start justify-between mb-2">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-blue-700 font-mono text-sm">{plan.planCode || plan.id.slice(0, 8)}</span>
                    <span className={`px-2 py-0.5 rounded text-xs ${getSeverityColor(plan.priority || 'medium')}`}>
                      {plan.priority || 'medium'}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-xs ${remediationStatusColor(plan.status)}`}>
                      {(plan.status ?? '').replace('_', ' ')}
                    </span>
                  </div>
                  <h4 className="text-gray-900 font-medium">{plan.planTitle || 'Remediation Plan'}</h4>
                  {plan.description && <p className="text-sm text-gray-600">{plan.description}</p>}
                </div>
                <div className="text-right">
                  <p className="text-xs text-gray-600">Target Completion</p>
                  <p className="text-gray-900 text-sm">{plan.targetCompletionDate || 'Not set'}</p>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2 mb-2">
                <div>
                  <p className="text-xs text-gray-600">Finding</p>
                  <p className="text-sm text-gray-700">{plan.findingCode || '-'}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-600">Audit</p>
                  <p className="text-sm text-gray-700">{plan.auditName || '-'}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-600">Responsible</p>
                  <p className="text-sm text-gray-700">{plan.responsiblePersonName || '-'}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-600">Progress</p>
                  <p className="text-sm text-gray-700">{plan.progressPercent ?? 0}%</p>
                </div>
              </div>

              {plan.correctiveAction && (
                <div className="text-sm text-gray-700 pt-3 border-t border-gray-200">
                  <span className="text-gray-600">Corrective Action:</span> {plan.correctiveAction}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// Reports Section
// ============================================================================

function ReportsSection({
  dashboard,
  alerts,
  subTab,
  statutorySummary,
  statutoryLoading,
  statutoryError,
  onReloadStatutory,
  onOpenAlert,
}: {
  dashboard: ComplianceDashboard | null;
  alerts: ComplianceAlert[];
  subTab: ReportsSubTab;
  statutorySummary: StatutoryReportSummary | null;
  statutoryLoading: boolean;
  statutoryError: string | null;
  onReloadStatutory: () => void;
  onOpenAlert: (alert: ComplianceAlert) => void;
}) {
  const [severityFilter, setSeverityFilter] = useState('');
  const shownAlerts = alerts.filter((a) => !severityFilter || a.severity === severityFilter);
  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical': return 'bg-red-50 text-red-700';
      case 'high': return 'bg-orange-50 text-orange-700';
      case 'medium': return 'bg-yellow-50 text-yellow-700';
      case 'low': return 'bg-green-50 text-green-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  if (subTab === 'dashboard') {
    return <ComplianceDashboardView dashboard={dashboard} />;
  }

  if (subTab === 'alerts') {
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900">Compliance Alerts</h3>
          <div className="flex gap-2">
            <FilterSelect value={severityFilter} onChange={setSeverityFilter} options={['critical', 'high', 'medium']} label="All severities" />
          </div>
        </div>

        <div className="space-y-2">
          {shownAlerts.length === 0 && <p className="text-center py-3 text-gray-500">Nothing needs attention</p>}
          {shownAlerts.map((alert) => (
            <div key={alert.id} className="bg-white rounded-lg p-3 border border-gray-200">
              <div className="flex items-start justify-between mb-2">
                <div className="flex items-start gap-3">
                  <div className={`p-2 rounded-lg ${
                    alert.severity === 'critical' ? 'bg-red-50' :
                    alert.severity === 'high' ? 'bg-orange-50' :
                    alert.severity === 'medium' ? 'bg-yellow-50' :
                    'bg-gray-100'
                  }`}>
                    <Bell className={`h-5 w-5 ${
                      alert.severity === 'critical' ? 'text-red-700' :
                      alert.severity === 'high' ? 'text-orange-700' :
                      alert.severity === 'medium' ? 'text-yellow-700' :
                      'text-gray-600'
                    }`} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-blue-700 font-mono text-sm">{alert.alertCode}</span>
                      <span className={`px-2 py-0.5 rounded text-xs ${getSeverityColor(alert.severity)}`}>
                        {alert.severity}
                      </span>
                      <span className={`px-2 py-0.5 rounded text-xs ${
                        alert.status === 'acknowledged' ? 'bg-green-50 text-green-700' :
                        alert.status === 'resolved' ? 'bg-blue-50 text-blue-700' :
                        'bg-yellow-50 text-yellow-700'
                      }`}>
                        {alert.status}
                      </span>
                    </div>
                    <h4 className="text-gray-900 font-medium">{alert.alertTitle}</h4>
                    <p className="text-sm text-gray-600">{alert.alertMessage}</p>
                  </div>
                </div>
                <div className="text-right">
                  {alert.daysUntilDue && alert.daysUntilDue > 0 ? (
                    <p className="text-yellow-700 font-medium">{alert.daysUntilDue} days</p>
                  ) : alert.daysOverdue && alert.daysOverdue > 0 ? (
                    <p className="text-red-700 font-medium">{alert.daysOverdue} days overdue</p>
                  ) : null}
                  <p className="text-xs text-gray-600">Due: {alert.dueDate}</p>
                </div>
              </div>

              {alert.actionRequired && (
                <div className="flex items-center gap-2 text-sm pt-3 border-t border-gray-200">
                  <AlertCircle className="h-4 w-4 text-yellow-700" />
                  <span className="text-gray-700">Action Required: {alert.actionRequired}</span>
                </div>
              )}

              {alert.status === 'active' && (
                <div className="flex gap-2 mt-3 pt-3 border-t border-gray-200">
                  <button onClick={() => onOpenAlert(alert)} className="text-blue-700 hover:text-blue-700 text-sm">Go to {alert.alertType}</button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Statutory Reports — aggregated from real PF/ESI/PT statutory filings.
  const categoryLabel = (c: string) =>
    c.replace(/-/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-900">Statutory Reports</h3>
        <Button
          variant="ghost"
          onClick={onReloadStatutory}
        >
          <RefreshCw />
          Refresh
        </Button>
      </div>

      {statutoryLoading ? (
        <div className="bg-white rounded-lg p-3 border border-gray-200 text-center text-gray-500">
          Generating report...
        </div>
      ) : statutoryError ? (
        <div className="bg-white rounded-lg p-3 border border-gray-200 text-center text-red-700">
          {statutoryError}
          <div className="mt-3">
            <button onClick={onReloadStatutory} className="text-blue-700 hover:text-blue-700 text-sm">Retry</button>
          </div>
        </div>
      ) : !statutorySummary || statutorySummary.totalFilings === 0 ? (
        <div className="bg-white rounded-lg p-3 border border-gray-200 text-center text-gray-500">
          No statutory filing data available to report.
        </div>
      ) : (
        <div className="space-y-2">
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
            <div className="bg-white rounded-lg p-3 border border-gray-200">
              <p className="text-sm text-gray-600 mb-1">Total Filings</p>
              <p className="text-xl font-semibold text-gray-900">{statutorySummary.totalFilings}</p>
            </div>
            <div className="bg-white rounded-lg p-3 border border-gray-200">
              <p className="text-sm text-gray-600 mb-1">Total Amount</p>
              <p className="text-xl font-semibold text-gray-900">{currencySign()}{(statutorySummary.totalAmount ?? 0).toLocaleString()}</p>
            </div>
            <div className="bg-white rounded-lg p-3 border border-gray-200">
              <p className="text-sm text-gray-600 mb-1">Categories</p>
              <p className="text-xl font-semibold text-gray-900">{(statutorySummary.byCategory ?? []).length}</p>
            </div>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <DataGrid emptyText={null}>
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Filings</th>
                  <th>Amount</th>
                  <th>Pending</th>
                  <th>Filed</th>
                  <th>Paid</th>
                </tr>
              </thead>
              <tbody>
                {(statutorySummary.byCategory ?? []).map((row) => (
                  <tr key={row.category} className="hover:bg-gray-750">
                    <td className="text-gray-900">{categoryLabel(row.category)}</td>
                    <td className="text-gray-700">{row.count}</td>
                    <td className="text-gray-700">{currencySign()}{(row.totalAmount ?? 0).toLocaleString()}</td>
                    <td className="text-yellow-700">{row.pending}</td>
                    <td className="text-blue-700">{row.filed}</td>
                    <td className="text-green-700">{row.paid}</td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>
          <p className="text-xs text-gray-500">
            Generated {dateTimeText(statutorySummary.generatedAt)}
          </p>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// Main Page Component
// ============================================================================

export default function HRCompliancePage() {
  const [mainTab, setMainTab] = useState<MainTab>('labor_laws');
  const [laborLawsSubTab, setLaborLawsSubTab] = useState<LaborLawsSubTab>('tracker');
  const [statutoryReturnsSubTab, setStatutoryReturnsSubTab] = useState<StatutoryReturnsSubTab>('pf');
  const [licensesSubTab, setLicensesSubTab] = useState<LicensesSubTab>('master');
  const [policySubTab, setPolicySubTab] = useState<PolicySubTab>('violations');
  const [equalOpportunitySubTab, setEqualOpportunitySubTab] = useState<EqualOpportunitySubTab>('diversity');
  const [auditSubTab, setAuditSubTab] = useState<AuditSubTab>('audits');
  const [reportsSubTab, setReportsSubTab] = useState<ReportsSubTab>('dashboard');

  const [dashboard, setDashboard] = useState<ComplianceDashboard | null>(null);
  const [trackers, setTrackers] = useState<ComplianceTracker[]>([]);
  const [registers, setRegisters] = useState<LaborRegister[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<ComplianceCalendarEvent[]>([]);
  const [statutoryReturns, setStatutoryReturns] = useState<StatutoryReturn[]>([]);
  const [licenses, setLicenses] = useState<License[]>([]);
  const [policyViolations, setPolicyViolations] = useState<PolicyViolation[]>([]);
  const [disciplinaryActions, setDisciplinaryActions] = useState<DisciplinaryAction[]>([]);
  const [diversityMetrics, setDiversityMetrics] = useState<DiversityMetrics[]>([]);
  const [grievances, setGrievances] = useState<Grievance[]>([]);
  const [audits, setAudits] = useState<ComplianceAudit[]>([]);
  const [auditFindings, setAuditFindings] = useState<AuditFinding[]>([]);
  const [alerts, setAlerts] = useState<ComplianceAlert[]>([]);

  // Real-backend sections (compliance certificates, policy acknowledgments,
  // POSH complaints, remediation plans, statutory reports).
  const [certificates, setCertificates] = useState<ComplianceCertificateRecord[]>([]);
  const [certLoading, setCertLoading] = useState(true);
  const [certError, setCertError] = useState<string | null>(null);

  const [acknowledgments, setAcknowledgments] = useState<PolicyAcknowledgmentRecord[]>([]);
  const [ackLoading, setAckLoading] = useState(true);
  const [ackError, setAckError] = useState<string | null>(null);

  const [poshComplaints, setPoshComplaints] = useState<PoshComplaintRecord[]>([]);
  const [poshLoading, setPoshLoading] = useState(true);
  const [poshError, setPoshError] = useState<string | null>(null);

  const [remediationPlans, setRemediationPlans] = useState<RemediationPlanRecord[]>([]);
  const [remediationLoading, setRemediationLoading] = useState(true);
  const [remediationError, setRemediationError] = useState<string | null>(null);

  const [statutorySummary, setStatutorySummary] = useState<StatutoryReportSummary | null>(null);
  const [statutoryLoading, setStatutoryLoading] = useState(true);
  const [statutoryError, setStatutoryError] = useState<string | null>(null);

  const loadCertificates = async () => {
    setCertLoading(true);
    setCertError(null);
    try {
      const data = await HRComplianceService.getComplianceCertificates();
      setCertificates(Array.isArray(data) ? data : []);
    } catch (error) {
      setCertError('Failed to load compliance certificates.');
      console.error('Error loading compliance certificates:', error);
    } finally {
      setCertLoading(false);
    }
  };

  const loadAcknowledgments = async () => {
    setAckLoading(true);
    setAckError(null);
    try {
      const data = await HRComplianceService.getPolicyAcknowledgments();
      setAcknowledgments(Array.isArray(data) ? data : []);
    } catch (error) {
      setAckError('Failed to load policy acknowledgments.');
      console.error('Error loading policy acknowledgments:', error);
    } finally {
      setAckLoading(false);
    }
  };

  const loadPoshComplaints = async () => {
    setPoshLoading(true);
    setPoshError(null);
    try {
      const data = await HRComplianceService.getPoshComplaints();
      setPoshComplaints(Array.isArray(data) ? data : []);
    } catch (error) {
      setPoshError('Failed to load POSH complaints.');
      console.error('Error loading POSH complaints:', error);
    } finally {
      setPoshLoading(false);
    }
  };

  const loadRemediationPlans = async () => {
    setRemediationLoading(true);
    setRemediationError(null);
    try {
      const data = await HRComplianceService.getRemediationPlans();
      setRemediationPlans(Array.isArray(data) ? data : []);
    } catch (error) {
      setRemediationError('Failed to load remediation plans.');
      console.error('Error loading remediation plans:', error);
    } finally {
      setRemediationLoading(false);
    }
  };

  const loadStatutorySummary = async () => {
    setStatutoryLoading(true);
    setStatutoryError(null);
    try {
      const data = await HRComplianceService.getStatutoryReportSummary();
      setStatutorySummary(data ?? null);
    } catch (error) {
      setStatutoryError('Failed to load statutory reports.');
      console.error('Error loading statutory reports:', error);
    } finally {
      setStatutoryLoading(false);
    }
  };

  useEffect(() => {
    loadCertificates();
    loadAcknowledgments();
    loadPoshComplaints();
    loadRemediationPlans();
    loadStatutorySummary();
  }, []);

  useEffect(() => {
    loadDashboard();
    loadTrackers();
    loadRegisters();
    loadCalendarEvents();
    loadStatutoryReturns();
    loadLicenses();
    loadPolicyViolations();
    loadDisciplinaryActions();
    loadDiversityMetrics();
    loadGrievances();
    loadAudits();
    loadAuditFindings();
    loadAlerts();
  }, []);

  const loadDashboard = async () => {
    try {
      const data = await HRComplianceService.getDashboard();
      setDashboard(data);
    } catch (error) {
      console.error('Error loading dashboard:', error);
    }
  };

  const loadTrackers = async () => {
    try {
      const data = await HRComplianceService.getComplianceTrackers();
      setTrackers(data);
    } catch (error) {
      console.error('Error loading trackers:', error);
    }
  };

  const loadRegisters = async () => {
    try {
      const data = await HRComplianceService.getLaborRegisters();
      setRegisters(data);
    } catch (error) {
      console.error('Error loading registers:', error);
    }
  };

  const loadCalendarEvents = async () => {
    try {
      const data = await HRComplianceService.getComplianceCalendarEvents();
      setCalendarEvents(data);
    } catch (error) {
      console.error('Error loading calendar events:', error);
    }
  };

  const loadStatutoryReturns = async () => {
    try {
      const data = await HRComplianceService.getStatutoryReturns();
      setStatutoryReturns(data);
    } catch (error) {
      console.error('Error loading statutory returns:', error);
    }
  };

  const loadLicenses = async () => {
    try {
      const data = await HRComplianceService.getLicenses();
      setLicenses(data);
    } catch (error) {
      console.error('Error loading licenses:', error);
    }
  };

  const loadPolicyViolations = async () => {
    try {
      const data = await HRComplianceService.getPolicyViolations();
      setPolicyViolations(data);
    } catch (error) {
      console.error('Error loading policy violations:', error);
    }
  };

  const loadDisciplinaryActions = async () => {
    try {
      const data = await HRComplianceService.getDisciplinaryActions();
      setDisciplinaryActions(data);
    } catch (error) {
      console.error('Error loading disciplinary actions:', error);
    }
  };

  const loadDiversityMetrics = async () => {
    try {
      const data = await HRComplianceService.getDiversityMetrics();
      setDiversityMetrics(data);
    } catch (error) {
      console.error('Error loading diversity metrics:', error);
    }
  };

  const loadGrievances = async () => {
    try {
      const data = await HRComplianceService.getGrievances();
      setGrievances(data);
    } catch (error) {
      console.error('Error loading grievances:', error);
    }
  };

  const loadAudits = async () => {
    try {
      const data = await HRComplianceService.getComplianceAudits();
      setAudits(data);
    } catch (error) {
      console.error('Error loading audits:', error);
    }
  };

  const loadAuditFindings = async () => {
    try {
      const data = await HRComplianceService.getAuditFindings();
      setAuditFindings(data);
    } catch (error) {
      console.error('Error loading audit findings:', error);
    }
  };

  const loadAlerts = async () => {
    try {
      const data = await HRComplianceService.getComplianceAlerts();
      setAlerts(data);
    } catch (error) {
      console.error('Error loading alerts:', error);
    }
  };

  const mainTabs = [
    { id: 'labor_laws' as MainTab, label: 'Labor Laws', icon: Scale },
    { id: 'statutory_returns' as MainTab, label: 'Statutory Returns', icon: FileText },
    { id: 'licenses' as MainTab, label: 'Licenses & Registrations', icon: FileCheck },
    { id: 'policy' as MainTab, label: 'Policy Compliance', icon: ClipboardCheck },
    { id: 'equal_opportunity' as MainTab, label: 'Equal Opportunity', icon: Users },
    { id: 'audit' as MainTab, label: 'Audit & Compliance', icon: Shield },
    { id: 'reports' as MainTab, label: 'Compliance Reports', icon: BarChart3 },
  ];

  const laborLawsSubTabs = [
    { id: 'tracker' as LaborLawsSubTab, label: 'Compliance Tracker', icon: Activity },
    { id: 'registers' as LaborLawsSubTab, label: 'Labor Registers', icon: FileText },
    { id: 'calendar' as LaborLawsSubTab, label: 'Compliance Calendar', icon: Calendar },
  ];

  const statutoryReturnsSubTabs = [
    { id: 'pf' as StatutoryReturnsSubTab, label: 'PF Returns', icon: FileText },
    { id: 'esi' as StatutoryReturnsSubTab, label: 'ESI Returns', icon: FileText },
    { id: 'tds' as StatutoryReturnsSubTab, label: 'TDS Returns', icon: FileText },
    { id: 'pt' as StatutoryReturnsSubTab, label: 'PT Returns', icon: FileText },
    { id: 'lwf' as StatutoryReturnsSubTab, label: 'LWF Returns', icon: FileText },
  ];

  const licensesSubTabs = [
    { id: 'master' as LicensesSubTab, label: 'License Master', icon: FileCheck },
    { id: 'renewal' as LicensesSubTab, label: 'Renewal Tracking', icon: RefreshCw },
    { id: 'certificates' as LicensesSubTab, label: 'Compliance Certificates', icon: Award },
  ];

  const policySubTabs = [
    { id: 'acknowledgment' as PolicySubTab, label: 'Policy Acknowledgment', icon: CheckCircle },
    { id: 'violations' as PolicySubTab, label: 'Policy Violations', icon: AlertTriangle },
    { id: 'disciplinary' as PolicySubTab, label: 'Disciplinary Actions', icon: Briefcase },
  ];

  const equalOpportunitySubTabs = [
    { id: 'diversity' as EqualOpportunitySubTab, label: 'Diversity Metrics', icon: PieChart },
    { id: 'eeo_reports' as EqualOpportunitySubTab, label: 'EEO Reports', icon: FileText },
    { id: 'grievance' as EqualOpportunitySubTab, label: 'Grievance Redressal', icon: Users },
    { id: 'posh' as EqualOpportunitySubTab, label: 'POSH Compliance', icon: Shield },
  ];

  const auditSubTabs = [
    { id: 'audits' as AuditSubTab, label: 'Compliance Audits', icon: ClipboardCheck },
    { id: 'findings' as AuditSubTab, label: 'Audit Findings', icon: AlertCircle },
    { id: 'remediation' as AuditSubTab, label: 'Remediation Plans', icon: Activity },
  ];

  const reportsSubTabs = [
    { id: 'dashboard' as ReportsSubTab, label: 'Compliance Dashboard', icon: BarChart3 },
    { id: 'statutory' as ReportsSubTab, label: 'Statutory Reports', icon: FileText },
    { id: 'alerts' as ReportsSubTab, label: 'Compliance Alerts', icon: Bell },
  ];

  const getCurrentSubTabs = () => {
    switch (mainTab) {
      case 'labor_laws': return laborLawsSubTabs;
      case 'statutory_returns': return statutoryReturnsSubTabs;
      case 'licenses': return licensesSubTabs;
      case 'policy': return policySubTabs;
      case 'equal_opportunity': return equalOpportunitySubTabs;
      case 'audit': return auditSubTabs;
      case 'reports': return reportsSubTabs;
      default: return [];
    }
  };

  const getCurrentSubTab = () => {
    switch (mainTab) {
      case 'labor_laws': return laborLawsSubTab;
      case 'statutory_returns': return statutoryReturnsSubTab;
      case 'licenses': return licensesSubTab;
      case 'policy': return policySubTab;
      case 'equal_opportunity': return equalOpportunitySubTab;
      case 'audit': return auditSubTab;
      case 'reports': return reportsSubTab;
      default: return '';
    }
  };

  const setCurrentSubTab = (tab: string) => {
    switch (mainTab) {
      case 'labor_laws': setLaborLawsSubTab(tab as LaborLawsSubTab); break;
      case 'statutory_returns': setStatutoryReturnsSubTab(tab as StatutoryReturnsSubTab); break;
      case 'licenses': setLicensesSubTab(tab as LicensesSubTab); break;
      case 'policy': setPolicySubTab(tab as PolicySubTab); break;
      case 'equal_opportunity': setEqualOpportunitySubTab(tab as EqualOpportunitySubTab); break;
      case 'audit': setAuditSubTab(tab as AuditSubTab); break;
      case 'reports': setReportsSubTab(tab as ReportsSubTab); break;
    }
  };

  const openAlert = (alert: ComplianceAlert) => {
    switch (alert.alertType) {
      case 'licence': setMainTab('licenses'); setLicensesSubTab('renewal'); break;
      case 'return': setMainTab('statutory_returns'); break;
      case 'grievance': setMainTab('equal_opportunity'); setEqualOpportunitySubTab('grievance'); break;
      case 'register': setMainTab('labor_laws'); setLaborLawsSubTab('tracker'); break;
      case 'audit': setMainTab('audit'); setAuditSubTab('audits'); break;
    }
  };

  const reloadAll = () => {
    loadCertificates();
    loadAcknowledgments();
    loadPoshComplaints();
    loadRemediationPlans();
    loadStatutorySummary();
    loadDashboard();
    loadTrackers();
    loadRegisters();
    loadCalendarEvents();
    loadStatutoryReturns();
    loadLicenses();
    loadPolicyViolations();
    loadDisciplinaryActions();
    loadDiversityMetrics();
    loadGrievances();
    loadAudits();
    loadAuditFindings();
    loadAlerts();
  };

  const renderContent = () => {
    switch (mainTab) {
      case 'labor_laws':
        return (
          <LaborLawsSection
            trackers={trackers}
            registers={registers}
            calendarEvents={calendarEvents}
            subTab={laborLawsSubTab}
            onReloadTrackers={loadTrackers}
            onReloadRegisters={loadRegisters}
            onReloadCalendar={loadCalendarEvents}
          />
        );
      case 'statutory_returns':
        return (
          <StatutoryReturnsSection
            returns={statutoryReturns}
            subTab={statutoryReturnsSubTab}
            onReloadReturns={loadStatutoryReturns}
          />
        );
      case 'licenses':
        return (
          <LicensesSection
            licenses={licenses}
            subTab={licensesSubTab}
            certificates={certificates}
            certLoading={certLoading}
            certError={certError}
            onReloadCertificates={loadCertificates}
            onReloadLicenses={loadLicenses}
          />
        );
      case 'policy':
        return (
          <PolicyComplianceSection
            violations={policyViolations}
            disciplinaryActions={disciplinaryActions}
            subTab={policySubTab}
            acknowledgments={acknowledgments}
            ackLoading={ackLoading}
            ackError={ackError}
            onReloadAcknowledgments={loadAcknowledgments}
            onReloadViolations={() => { loadPolicyViolations(); loadDisciplinaryActions(); }}
          />
        );
      case 'equal_opportunity':
        return (
          <EqualOpportunitySection
            diversityMetrics={diversityMetrics}
            grievances={grievances}
            subTab={equalOpportunitySubTab}
            poshComplaints={poshComplaints}
            poshLoading={poshLoading}
            poshError={poshError}
            onReloadPosh={loadPoshComplaints}
            onReloadGrievances={loadGrievances}
          />
        );
      case 'audit':
        return (
          <AuditSection
            audits={audits}
            findings={auditFindings}
            subTab={auditSubTab}
            remediationPlans={remediationPlans}
            remediationLoading={remediationLoading}
            remediationError={remediationError}
            onReloadRemediation={loadRemediationPlans}
            onReloadAudits={loadAudits}
          />
        );
      case 'reports':
        return (
          <ReportsSection
            dashboard={dashboard}
            alerts={alerts}
            subTab={reportsSubTab}
            statutorySummary={statutorySummary}
            statutoryLoading={statutoryLoading}
            statutoryError={statutoryError}
            onReloadStatutory={loadStatutorySummary}
            onOpenAlert={openAlert}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="p-3 bg-white">
      <div className="max-w-7xl mx-auto space-y-2">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">HR Compliance</h1>
            <p className="text-gray-600">Manage labor laws, statutory compliance, licenses, and audits</p>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={reloadAll}>
              <RefreshCw />
              Refresh
            </Button>
          </div>
        </div>

        {/* Dashboard Summary */}
        <ComplianceDashboardView dashboard={dashboard} />

        {/* Main Tabs */}
        <div className="border-b border-gray-200">
          <div className="flex gap-1 overflow-x-auto">
            {mainTabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setMainTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                  mainTab === tab.id
                    ? 'border-blue-500 text-blue-700'
                    : 'border-transparent text-gray-600 hover:text-gray-700'
                }`}
              >
                <tab.icon className="h-4 w-4" />
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Sub Tabs */}
        <div className="flex flex-wrap gap-2">
          {getCurrentSubTabs().map((tab) => (
            <button
              key={tab.id}
              onClick={() => setCurrentSubTab(tab.id)}
              className={`flex items-center gap-2 px-3 py-2 text-sm rounded-lg transition-colors ${
                getCurrentSubTab() === tab.id
                  ? 'bg-blue-600 text-white'
                  : 'bg-white text-gray-600 hover:bg-gray-100 hover:text-gray-700'
              }`}
            >
              <tab.icon className="h-4 w-4" />
              {tab.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="mt-3">
          {renderContent()}
        </div>
      </div>
    </div>
  );
}
