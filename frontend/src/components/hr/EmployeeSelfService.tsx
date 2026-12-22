'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  Building2,
  Calendar,
  Check,
  Clock,
  CreditCard,
  DollarSign,
  Download,
  Edit,
  FileText,
  GraduationCap,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Printer,
  TrendingUp,
  ShieldAlert,
  Upload,
  User,
  Users,
  X,
} from 'lucide-react';
import apiClient from '@/lib/api-client';
import MyConcerns from '@/components/hr/self-service/MyConcerns';
import { ModalWrapper } from '@/components/ui/ModalWrapper';
import { useToast } from '@/hooks/use-toast';
import { AttachmentsService } from '@/services/attachments.service';
import {
  ApplyLeaveInput,
  MySelfServiceApi,
  LeaveDayPart,
  MY_DOCUMENT_ATTACHMENT_TYPE,
  MyAttendance,
  MyCertificateRequest,
  MyContactInput,
  MyDocument,
  MyLeave,
  MyPayslip,
  MyProfile,
  MyTraining,
} from '@/services/employee-self-service.service';
import { openUrl } from '@/lib/safe-url';

type Tab = 'profile' | 'leave' | 'payroll' | 'attendance' | 'documents' | 'requests' | 'training' | 'concerns';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOC_CATEGORIES = ['personal', 'identity', 'education', 'employment', 'tax', 'medical', 'other'];
const CERTIFICATES: Array<{ value: string; label: string }> = [
  { value: 'employment', label: 'Employment certificate' },
  { value: 'experience', label: 'Experience letter' },
  { value: 'salary', label: 'Salary certificate' },
  { value: 'address', label: 'Address proof letter' },
  { value: 'noc', label: 'No-objection certificate' },
];

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const inr = (v: unknown) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(num(v));
const errText = (err: unknown, fallback: string) => {
  const e = err as { response?: { data?: { message?: unknown } }; message?: string };
  const m = e?.response?.data?.message;
  if (Array.isArray(m)) return m.join('; ');
  if (typeof m === 'string') return m;
  return e?.message || fallback;
};
const statusTone = (s: string) => {
  const v = s.toLowerCase();
  if (['approved', 'completed', 'paid', 'verified', 'delivered', 'present', 'filed', 'generated'].some((x) => v.includes(x))) return 'bg-green-100 text-green-800';
  if (['rejected', 'cancelled', 'absent', 'failed'].some((x) => v.includes(x))) return 'bg-red-100 text-red-800';
  if (['pending', 'submitted', 'draft', 'waiting', 'leave', 'late', 'half'].some((x) => v.includes(x))) return 'bg-yellow-100 text-yellow-800';
  return 'bg-blue-100 text-blue-800';
};

function Field({ icon: Icon, label, children }: { icon: React.ElementType; label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-sm font-medium text-gray-700 flex items-center gap-2">
        <Icon className="w-4 h-4" />
        {label}
      </label>
      {children}
    </div>
  );
}

export default function EmployeeSelfService() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<Tab>('profile');
  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [notLinked, setNotLinked] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // Per-tab data, loaded when a tab is first opened.
  const [leave, setLeave] = useState<MyLeave | null>(null);
  const [payslips, setPayslips] = useState<MyPayslip[] | null>(null);
  const [attendance, setAttendance] = useState<MyAttendance | null>(null);
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [documents, setDocuments] = useState<MyDocument[] | null>(null);
  const [requests, setRequests] = useState<MyCertificateRequest[] | null>(null);
  const [training, setTraining] = useState<MyTraining | null>(null);
  const [tabError, setTabError] = useState<string | null>(null);

  // Profile editing
  const [editing, setEditing] = useState(false);
  const [contact, setContact] = useState<MyContactInput>({});

  // Modals
  const [leaveForm, setLeaveForm] = useState<ApplyLeaveInput | null>(null);
  const [docForm, setDocForm] = useState<{ title: string; docCategory: string; documentNumber: string; expiryDate: string; file: File | null } | null>(null);
  const [requestForm, setRequestForm] = useState<{ recordType: string; purpose: string; addressedTo: string; deliveryMode: string } | null>(null);
  const [browseOpen, setBrowseOpen] = useState(false);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotLinked(null);
    try {
      setProfile(await MySelfServiceApi.profile());
    } catch (err) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 404) setNotLinked(errText(err, 'Your sign-in is not linked to an employee record.'));
      else setError(errText(err, 'Could not load your profile'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const loadTab = useCallback(
    async (tab: Tab, force = false) => {
      setTabError(null);
      try {
        if (tab === 'leave' && (force || !leave)) setLeave(await MySelfServiceApi.leave());
        if (tab === 'payroll' && (force || !payslips)) setPayslips(await MySelfServiceApi.payslips());
        if (tab === 'attendance') setAttendance(await MySelfServiceApi.attendance(month));
        if (tab === 'documents' && (force || !documents)) setDocuments(await MySelfServiceApi.documents());
        if (tab === 'requests' && (force || !requests)) setRequests(await MySelfServiceApi.requests());
        if (tab === 'training' && (force || !training)) setTraining(await MySelfServiceApi.training());
      } catch (err) {
        setTabError(errText(err, 'Could not load this section'));
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [month],
  );

  useEffect(() => {
    if (profile) loadTab(activeTab);
  }, [activeTab, profile, loadTab]);

  const run = async (key: string, fn: () => Promise<void>, failure: string) => {
    setBusy(key);
    try {
      await fn();
    } catch (err) {
      toast({ title: failure, description: errText(err, failure), variant: 'destructive' });
    } finally {
      setBusy(null);
    }
  };

  // ── profile ──
  const startEdit = () => {
    if (!profile) return;
    setContact({
      personalEmail: profile.personalEmail ?? '',
      mobileNumber: profile.mobileNumber ?? '',
      alternateNumber: profile.alternateNumber ?? '',
      currentAddress: profile.currentAddress ?? '',
      emergencyContactName: profile.emergencyContactName ?? '',
      emergencyContactRelation: profile.emergencyContactRelation ?? '',
      emergencyContactPhone: profile.emergencyContactPhone ?? '',
    });
    setEditing(true);
  };
  const saveContact = () =>
    run(
      'contact',
      async () => {
        const body: MyContactInput = {};
        (Object.keys(contact) as Array<keyof MyContactInput>).forEach((k) => {
          const v = (contact[k] ?? '').trim();
          if (v !== (profile?.[k] ?? '')) body[k] = v || undefined;
        });
        if (body.personalEmail === undefined) delete body.personalEmail;
        if (Object.keys(body).length === 0) {
          setEditing(false);
          return;
        }
        setProfile(await MySelfServiceApi.updateContact(body));
        setEditing(false);
        toast({ title: 'Contact details updated' });
      },
      'Could not update your details',
    );

  // ── leave ──
  const openLeave = () => {
    const today = new Date().toISOString().slice(0, 10);
    setLeaveForm({ leaveTypeId: leave?.types[0]?.id ?? '', fromDate: today, toDate: today, reason: '', fromDatePeriod: 'Full Day', toDatePeriod: 'Full Day' });
  };
  const submitLeave = () => {
    if (!leaveForm) return;
    run(
      'leave',
      async () => {
        const res = await MySelfServiceApi.applyLeave({ ...leaveForm, reason: (leaveForm.reason ?? '').trim() });
        toast({ title: 'Leave applied', description: `${res.applicationNumber} sent for approval` });
        setLeaveForm(null);
        await loadTab('leave', true);
      },
      'Could not apply for leave',
    );
  };
  const cancelLeave = (id: string) =>
    run(
      `cancel-${id}`,
      async () => {
        await MySelfServiceApi.cancelLeave(id);
        toast({ title: 'Leave cancelled' });
        await loadTab('leave', true);
      },
      'Could not cancel the leave',
    );

  // ── payslips ──
  const printSlip = (slip: MyPayslip) => {
    const win = window.open('', '_blank');
    if (!win) {
      toast({ title: 'Pop-up blocked', description: 'Allow pop-ups to print or save the payslip.', variant: 'destructive' });
      return;
    }
    const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
    const amt = (v: unknown) => num(v).toLocaleString('en-IN', { minimumFractionDigits: 2 });
    const rows = (list: Array<{ component: string; amount: unknown }>) =>
      list.filter((r) => num(r.amount) !== 0).map((r) => `<tr><td>${esc(r.component)}</td><td class="r">${amt(r.amount)}</td></tr>`).join('');
    win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Payslip ${esc(MONTHS[slip.month - 1])} ${slip.year}</title>
<style>body{font-family:Arial,sans-serif;max-width:760px;margin:32px auto;color:#111}table{width:100%;border-collapse:collapse}td,th{border:1px solid #bbb;padding:6px 10px}.r{text-align:right}.g{display:grid;grid-template-columns:1fr 1fr;gap:16px}</style></head><body>
<h2>Payslip for ${esc(MONTHS[slip.month - 1])} ${slip.year}</h2>
<p>${esc(slip.employeeName)} (${esc(slip.employeeCode)}) · ${esc(slip.designation ?? profile?.designation)} · ${esc(slip.department ?? profile?.department)}</p>
<p>Slip ${esc(slip.slipNumber)} · Working days ${esc(slip.workingDays)} · Paid days ${esc(slip.paidDays)} · LOP ${esc(slip.lopDays ?? 0)}</p>
<div class="g"><table><tr><th colspan="2">Earnings</th></tr>${rows(slip.earnings ?? [])}<tr><th>Gross</th><th class="r">${amt(slip.grossSalary)}</th></tr></table>
<table><tr><th colspan="2">Deductions</th></tr>${rows(slip.deductions ?? [])}<tr><th>Total</th><th class="r">${amt(slip.totalDeductions)}</th></tr></table></div>
<h3>Net pay: ${amt(slip.netSalary)}</h3>
<script>window.onload=function(){window.print()}</script></body></html>`);
    win.document.close();
  };
  const ytd = useMemo(() => {
    if (!payslips) return 0;
    const now = new Date();
    const fyStart = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    return payslips
      .filter((s) => (s.year === fyStart && s.month >= 4) || (s.year === fyStart + 1 && s.month <= 3))
      .reduce((t, s) => t + num(s.grossSalary), 0);
  }, [payslips]);

  // ── documents ──
  const uploadDoc = () => {
    if (!docForm || !profile) return;
    if (!docForm.file) {
      toast({ title: 'Choose a file to upload', variant: 'destructive' });
      return;
    }
    run(
      'doc',
      async () => {
        const att = await AttachmentsService.upload(docForm.file!, MY_DOCUMENT_ATTACHMENT_TYPE, profile.id);
        const doc = await MySelfServiceApi.addDocument({
          title: (docForm.title ?? '').trim(),
          docCategory: docForm.docCategory,
          documentNumber: (docForm.documentNumber ?? '').trim() || undefined,
          expiryDate: docForm.expiryDate || undefined,
          attachmentId: att.id,
        });
        setDocuments((d) => [doc, ...(d ?? [])]);
        setDocForm(null);
        toast({ title: 'Document uploaded', description: 'HR will verify it.' });
      },
      'Could not upload the document',
    );
  };
  const downloadDoc = (d: MyDocument) =>
    run(
      `dl-${d.id}`,
      async () => {
        if (d.attachmentId) {
          const res = await apiClient.get<Blob>(`/attachments/${d.attachmentId}/download`, { responseType: 'blob' });
          const href = URL.createObjectURL(res.data);
          const a = document.createElement('a');
          a.href = href;
          a.download = d.fileName || d.title;
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(href);
        } else if (d.fileUrl) {
          openUrl(d.fileUrl, '_blank', 'noopener,noreferrer');
        }
      },
      'Could not download the document',
    );

  // ── requests / training ──
  const submitRequest = () => {
    if (!requestForm) return;
    run(
      'request',
      async () => {
        const r = await MySelfServiceApi.addRequest({
          recordType: requestForm.recordType,
          purpose: (requestForm.purpose ?? '').trim(),
          addressedTo: (requestForm.addressedTo ?? '').trim() || undefined,
          deliveryMode: requestForm.deliveryMode,
        });
        setRequests((rs) => [r, ...(rs ?? [])]);
        setRequestForm(null);
        toast({ title: 'Request sent to HR' });
      },
      'Could not send the request',
    );
  };
  const enrol = (programId: string, title: string) =>
    run(
      `enrol-${programId}`,
      async () => {
        const res = await MySelfServiceApi.enrol(programId);
        toast({
          title: res.outcome === 'enrolled' ? 'Enrolment requested' : 'Added to the waitlist',
          description: res.outcome === 'enrolled' ? `${title}: waiting for approval` : `${title} is full`,
        });
        await loadTab('training', true);
      },
      'Could not enrol',
    );

  const tabs: Array<{ id: Tab; label: string; icon: React.ElementType }> = [
    { id: 'profile', label: 'My Profile', icon: User },
    { id: 'leave', label: 'Leave', icon: Calendar },
    { id: 'payroll', label: 'Payslips', icon: DollarSign },
    { id: 'attendance', label: 'Attendance', icon: Clock },
    { id: 'documents', label: 'My Documents', icon: FileText },
    { id: 'requests', label: 'HR Requests', icon: AlertCircle },
    { id: 'training', label: 'Training', icon: GraduationCap },
    { id: 'concerns', label: 'Raise a Concern', icon: ShieldAlert },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-gray-500">
        <Loader2 className="w-6 h-6 animate-spin mr-2" /> Loading your self-service portal…
      </div>
    );
  }
  if (notLinked) {
    return <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-gray-600">{notLinked}</div>;
  }
  if (error || !profile) {
    return (
      <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 flex items-center justify-between">
        <span>{error ?? 'Could not load your profile'}</span>
        <button onClick={loadProfile} className="text-sm font-medium underline">
          Try again
        </button>
      </div>
    );
  }

  const input = 'mt-1 w-full px-4 py-2 border border-gray-300 rounded-lg';
  const ro = `${input} bg-gray-50`;
  const spinner = <Loader2 className="w-5 h-5 animate-spin text-gray-400" />;

  return (
    <div className="w-full h-full bg-gradient-to-br from-gray-50 via-blue-50 to-indigo-50 p-3">
      <div className="mb-3">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Employee Self-Service Portal</h1>
        <p className="text-gray-600">
          {profile.fullName} · {profile.employeeCode}
          {profile.designation ? ` · ${profile.designation}` : ''}
        </p>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 mb-3">
        <div className="flex overflow-x-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-3 py-2 font-medium transition-colors whitespace-nowrap ${
                  activeTab === tab.id ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50' : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                }`}
              >
                <Icon className="w-5 h-5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-lg border border-gray-200 p-3">
        {tabError && (
          <div className="mb-3 bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 flex items-center justify-between text-sm">
            <span>{tabError}</span>
            <button onClick={() => loadTab(activeTab, true)} className="font-medium underline">
              Try again
            </button>
          </div>
        )}

        {activeTab === 'profile' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold text-gray-900">Personal Information</h2>
              {editing ? (
                <div className="flex gap-2">
                  <button onClick={() => setEditing(false)} className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">
                    <X className="w-4 h-4" /> Cancel
                  </button>
                  <button
                    onClick={saveContact}
                    disabled={busy !== null}
                    className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
                  >
                    <Check className="w-4 h-4" /> Save Changes
                  </button>
                </div>
              ) : (
                <button onClick={startEdit} className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
                  <Edit className="w-4 h-4" /> Edit Contact Details
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-2">
                <Field icon={User} label="Employee ID">
                  <input value={profile.employeeCode} disabled className={ro} />
                </Field>
                <Field icon={Mail} label="Work email">
                  <input value={profile.companyEmail ?? ''} disabled className={ro} />
                </Field>
                <Field icon={Mail} label="Personal email">
                  <input
                    type="email"
                    value={editing ? contact.personalEmail ?? '' : profile.personalEmail ?? ''}
                    disabled={!editing}
                    onChange={(e) => setContact({ ...contact, personalEmail: e.target.value })}
                    className={editing ? input : ro}
                  />
                </Field>
                <Field icon={Phone} label="Mobile">
                  <input
                    value={editing ? contact.mobileNumber ?? '' : profile.mobileNumber ?? ''}
                    disabled={!editing}
                    onChange={(e) => setContact({ ...contact, mobileNumber: e.target.value })}
                    className={editing ? input : ro}
                  />
                </Field>
                <Field icon={MapPin} label="Current address">
                  <textarea
                    rows={2}
                    value={editing ? contact.currentAddress ?? '' : profile.currentAddress ?? ''}
                    disabled={!editing}
                    onChange={(e) => setContact({ ...contact, currentAddress: e.target.value })}
                    className={editing ? input : ro}
                  />
                </Field>
              </div>
              <div className="space-y-2">
                <Field icon={Building2} label="Department">
                  <input value={profile.department ?? '—'} disabled className={ro} />
                </Field>
                <Field icon={Briefcase} label="Designation">
                  <input value={profile.designation ?? '—'} disabled className={ro} />
                </Field>
                <Field icon={Users} label="Reporting manager">
                  <input value={profile.reportingManager ?? '—'} disabled className={ro} />
                </Field>
                <Field icon={Calendar} label="Joined">
                  <input value={profile.joiningDate ?? '—'} disabled className={ro} />
                </Field>
                <Field icon={Phone} label="Emergency contact">
                  {editing ? (
                    <div className="grid grid-cols-3 gap-2">
                      <input placeholder="Name" value={contact.emergencyContactName ?? ''} onChange={(e) => setContact({ ...contact, emergencyContactName: e.target.value })} className={input} />
                      <input placeholder="Relation" value={contact.emergencyContactRelation ?? ''} onChange={(e) => setContact({ ...contact, emergencyContactRelation: e.target.value })} className={input} />
                      <input placeholder="Phone" value={contact.emergencyContactPhone ?? ''} onChange={(e) => setContact({ ...contact, emergencyContactPhone: e.target.value })} className={input} />
                    </div>
                  ) : (
                    <input
                      disabled
                      className={ro}
                      value={[profile.emergencyContactName, profile.emergencyContactRelation, profile.emergencyContactPhone].filter(Boolean).join(' · ') || '—'}
                    />
                  )}
                </Field>
              </div>
            </div>
            <p className="text-xs text-gray-500">Department, designation and bank details are maintained by HR.</p>
          </div>
        )}

        {activeTab === 'leave' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold text-gray-900">Leave</h2>
              <button
                onClick={openLeave}
                disabled={!leave || (leave.types ?? []).length === 0}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                Apply Leave
              </button>
            </div>
            {!leave ? (
              spinner
            ) : (
              <>
                <h3 className="text-lg font-semibold text-gray-900">Balances {leave.year}</h3>
                {(leave.balances ?? []).length === 0 ? (
                  <p className="text-sm text-gray-500">No leave balances have been allocated to you for {leave.year}.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                    {(leave.balances ?? []).map((b) => (
                      <div key={b.leaveTypeId} className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-lg p-3 border border-blue-200 text-sm">
                        <div className="flex items-center justify-between mb-2">
                          <h4 className="font-semibold text-gray-900">{b.leaveType}</h4>
                          <Calendar className="w-5 h-5 text-blue-600" />
                        </div>
                        <div className="flex justify-between"><span className="text-gray-600">Available to apply:</span><span className="font-bold text-green-600">{b.free} days</span></div>
                        <div className="flex justify-between"><span className="text-gray-600">Used:</span><span>{b.used} days</span></div>
                        {b.pending > 0 && <div className="flex justify-between"><span className="text-gray-600">Awaiting approval:</span><span className="text-yellow-600">{b.pending} days</span></div>}
                      </div>
                    ))}
                  </div>
                )}
                <h3 className="text-lg font-semibold text-gray-900">Applications</h3>
                {(leave.applications ?? []).length === 0 ? (
                  <p className="text-sm text-gray-500">You have not applied for leave yet.</p>
                ) : (
                  <div className="space-y-2">
                    {(leave.applications ?? []).map((a) => {
                      const cancellable = ['Draft', 'Submitted', 'On Hold'].includes(a.status) || (a.status === 'Approved' && a.fromDate > new Date().toISOString().slice(0, 10));
                      return (
                        <div key={a.id} className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <p className="font-semibold text-gray-900">
                                {a.leaveType}: {a.fromDate} to {a.toDate} ({a.totalDays} day{a.totalDays === 1 ? '' : 's'})
                              </p>
                              <p className="text-sm text-gray-600">{a.applicationNumber} · {a.reason}</p>
                              {a.approvedBy && <p className="text-xs text-gray-500">Approved by {a.approvedBy} on {a.approvedOn}</p>}
                              {a.rejectionReason && <p className="text-xs text-red-600">Rejected: {a.rejectionReason}</p>}
                            </div>
                            <div className="flex items-center gap-2">
                              <span className={`px-3 py-1 rounded-full text-sm font-medium ${statusTone(a.status)}`}>{a.status}</span>
                              {cancellable && (
                                <button
                                  onClick={() => cancelLeave(a.id)}
                                  disabled={busy !== null}
                                  className="px-3 py-1 text-sm border border-red-200 text-red-600 rounded-lg hover:bg-red-50 disabled:opacity-50"
                                >
                                  Cancel
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {activeTab === 'payroll' && (
          <div className="space-y-3">
            <h2 className="text-2xl font-bold text-gray-900">Payslips</h2>
            {!payslips ? (
              spinner
            ) : payslips.length === 0 ? (
              <p className="text-sm text-gray-500">No payslips have been issued to you yet.</p>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="bg-gradient-to-br from-green-50 to-emerald-50 rounded-lg p-3 border border-green-200">
                    <div className="flex items-center gap-3 mb-2"><DollarSign className="w-6 h-6 text-green-600" /><h3 className="font-semibold text-gray-900">Latest Gross Pay</h3></div>
                    <p className="text-3xl font-bold text-green-600">{inr(payslips[0].grossSalary)}</p>
                    <p className="text-sm text-gray-600 mt-1">{MONTHS[payslips[0].month - 1]} {payslips[0].year}</p>
                  </div>
                  <div className="bg-gradient-to-br from-blue-50 to-cyan-50 rounded-lg p-3 border border-blue-200">
                    <div className="flex items-center gap-3 mb-2"><CreditCard className="w-6 h-6 text-blue-600" /><h3 className="font-semibold text-gray-900">Latest Net Pay</h3></div>
                    <p className="text-3xl font-bold text-blue-600">{inr(payslips[0].netSalary)}</p>
                    <p className="text-sm text-gray-600 mt-1">{MONTHS[payslips[0].month - 1]} {payslips[0].year}</p>
                  </div>
                  <div className="bg-gradient-to-br from-purple-50 to-pink-50 rounded-lg p-3 border border-purple-200">
                    <div className="flex items-center gap-3 mb-2"><TrendingUp className="w-6 h-6 text-purple-600" /><h3 className="font-semibold text-gray-900">Gross this financial year</h3></div>
                    <p className="text-3xl font-bold text-purple-600">{inr(ytd)}</p>
                    <p className="text-sm text-gray-600 mt-1">April to date</p>
                  </div>
                </div>
                <div className="space-y-2">
                  {payslips.map((s) => (
                    <div key={s.id} className="bg-gray-50 rounded-lg p-3 border border-gray-200 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <FileText className="w-5 h-5 text-gray-600" />
                        <div>
                          <p className="font-semibold text-gray-900">{MONTHS[s.month - 1]} {s.year}</p>
                          <p className="text-sm text-gray-600">
                            Net {inr(s.netSalary)} · Gross {inr(s.grossSalary)} · Deductions {inr(s.totalDeductions)} · {s.status}
                          </p>
                        </div>
                      </div>
                      <button onClick={() => printSlip(s)} className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
                        <Printer className="w-4 h-4" /> Print / Save PDF
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {activeTab === 'attendance' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold text-gray-900">Attendance</h2>
              <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg text-sm" />
            </div>
            {!attendance ? (
              spinner
            ) : (
              <>
                <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
                  {(
                    [
                      ['Present', attendance.summary.present],
                      ['Half day', attendance.summary.halfDay],
                      ['On leave', attendance.summary.onLeave],
                      ['Absent', attendance.summary.absent],
                      ['Late', attendance.summary.late],
                      ['Hours', attendance.summary.hours],
                    ] as const
                  ).map(([k, v]) => (
                    <div key={k} className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                      <p className="text-xs text-gray-500">{k}</p>
                      <p className="text-xl font-bold text-gray-900">{v}</p>
                    </div>
                  ))}
                </div>
                {(attendance.records ?? []).length === 0 ? (
                  <p className="text-sm text-gray-500">No attendance recorded for this month.</p>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 text-left text-gray-600">
                      <tr>
                        <th className="px-3 py-2">Date</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2">In</th>
                        <th className="px-3 py-2">Out</th>
                        <th className="px-3 py-2 text-right">Hours</th>
                        <th className="px-3 py-2 text-right">Late (min)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {(attendance.records ?? []).map((r) => (
                        <tr key={r.id}>
                          <td className="px-3 py-2">{r.date}</td>
                          <td className="px-3 py-2"><span className={`px-2 py-0.5 rounded-full text-xs ${statusTone(r.status)}`}>{r.status}</span></td>
                          <td className="px-3 py-2">{r.checkInTime ?? '—'}</td>
                          <td className="px-3 py-2">{r.checkOutTime ?? '—'}</td>
                          <td className="px-3 py-2 text-right">{r.workingHours}</td>
                          <td className="px-3 py-2 text-right">{r.lateBy || ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </>
            )}
          </div>
        )}

        {activeTab === 'documents' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold text-gray-900">My Documents</h2>
              <button
                onClick={() => setDocForm({ title: '', docCategory: 'personal', documentNumber: '', expiryDate: '', file: null })}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                <Upload className="w-4 h-4" /> Upload Document
              </button>
            </div>
            {!documents ? (
              spinner
            ) : documents.length === 0 ? (
              <p className="text-sm text-gray-500">No documents on file yet.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {documents.map((d) => (
                  <div key={d.id} className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-center gap-3">
                        <FileText className="w-8 h-8 text-blue-600" />
                        <div>
                          <p className="font-semibold text-gray-900">{d.title}</p>
                          <p className="text-sm text-gray-600 capitalize">{d.docCategory}{d.documentNumber ? ` · ${d.documentNumber}` : ''}</p>
                        </div>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-xs ${statusTone(d.status ?? '')}`}>{d.status}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-gray-500">
                      <span>Uploaded {d.uploadedOn ?? '—'}{d.expiryDate ? ` · expires ${d.expiryDate}` : ''}</span>
                      {d.attachmentId || d.fileUrl ? (
                        <button onClick={() => downloadDoc(d)} disabled={busy !== null} className="flex items-center gap-1 text-blue-600 hover:text-blue-700 font-medium text-sm">
                          <Download className="w-4 h-4" /> Download
                        </button>
                      ) : (
                        <span>No file attached</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'requests' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold text-gray-900">HR Requests</h2>
              <button
                onClick={() => setRequestForm({ recordType: 'employment', purpose: '', addressedTo: '', deliveryMode: 'email' })}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                New Request
              </button>
            </div>
            {!requests ? (
              spinner
            ) : requests.length === 0 ? (
              <p className="text-sm text-gray-500">You have not requested any letters or certificates.</p>
            ) : (
              <div className="space-y-2">
                {requests.map((r) => (
                  <div key={r.id} className="bg-gray-50 rounded-lg p-3 border border-gray-200 flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-gray-900">{CERTIFICATES.find((c) => c.value === r.recordType)?.label ?? r.recordType}</p>
                      <p className="text-sm text-gray-600">{r.purpose}{r.addressedTo ? ` · to ${r.addressedTo}` : ''}</p>
                      <p className="text-xs text-gray-500">Requested {r.requestDate ?? String(r.createdAt).slice(0, 10)} · by {r.deliveryMode}</p>
                      {r.rejectedReason && <p className="text-xs text-red-600">Rejected: {r.rejectedReason}</p>}
                    </div>
                    <span className={`px-3 py-1 rounded-full text-sm font-medium ${statusTone(r.status)}`}>{r.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'concerns' && <MyConcerns />}

        {activeTab === 'training' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold text-gray-900">Training & Development</h2>
              <button onClick={() => setBrowseOpen(true)} disabled={!training} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
                Browse Programs
              </button>
            </div>
            {!training ? (
              spinner
            ) : (training.enrollments ?? []).length === 0 ? (
              <p className="text-sm text-gray-500">You are not enrolled on any training yet.</p>
            ) : (
              <div className="space-y-2">
                {(training.enrollments ?? []).map((t) => (
                  <div key={t.id} className="bg-gray-50 rounded-lg p-3 border border-gray-200 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <GraduationCap className="w-6 h-6 text-blue-600" />
                      <div>
                        <p className="font-semibold text-gray-900">{t.programTitle}</p>
                        <p className="text-sm text-gray-600">
                          {[t.category, t.mode, t.startDate ? `from ${t.startDate}` : null].filter(Boolean).join(' · ')}
                          {t.score !== null && t.score !== undefined ? ` · score ${t.score}` : ''}
                        </p>
                      </div>
                    </div>
                    <span className={`px-3 py-1 rounded-full text-sm font-medium ${statusTone(t.status)}`}>{(t.status ?? '').replace(/_/g, ' ')}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <ModalWrapper isOpen={leaveForm !== null} onClose={() => setLeaveForm(null)} title="Apply for leave" size="md">
        {leaveForm && leave && (
          <div className="space-y-3">
            <label className="block text-sm text-gray-700">
              Leave type
              <select value={leaveForm.leaveTypeId} onChange={(e) => setLeaveForm({ ...leaveForm, leaveTypeId: e.target.value })} className={input}>
                {(leave.types ?? []).map((t) => {
                  const b = (leave.balances ?? []).find((x) => x.leaveTypeId === t.id);
                  return (
                    <option key={t.id} value={t.id}>
                      {t.name}{b ? ` (${b.free} available)` : ''}
                    </option>
                  );
                })}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-sm text-gray-700">
                From
                <input type="date" value={leaveForm.fromDate} onChange={(e) => setLeaveForm({ ...leaveForm, fromDate: e.target.value, toDate: leaveForm.toDate < e.target.value ? e.target.value : leaveForm.toDate })} className={input} />
              </label>
              <label className="block text-sm text-gray-700">
                To
                <input type="date" value={leaveForm.toDate} min={leaveForm.fromDate} onChange={(e) => setLeaveForm({ ...leaveForm, toDate: e.target.value })} className={input} />
              </label>
              {(leave.types ?? []).find((t) => t.id === leaveForm.leaveTypeId)?.allowHalfDay && (
                <>
                  <label className="block text-sm text-gray-700">
                    First day
                    <select value={leaveForm.fromDatePeriod} onChange={(e) => setLeaveForm({ ...leaveForm, fromDatePeriod: e.target.value as LeaveDayPart })} className={input}>
                      <option>Full Day</option>
                      <option>First Half</option>
                      <option>Second Half</option>
                    </select>
                  </label>
                  <label className="block text-sm text-gray-700">
                    Last day
                    <select value={leaveForm.toDatePeriod} onChange={(e) => setLeaveForm({ ...leaveForm, toDatePeriod: e.target.value as LeaveDayPart })} className={input}>
                      <option>Full Day</option>
                      <option>First Half</option>
                      <option>Second Half</option>
                    </select>
                  </label>
                </>
              )}
            </div>
            <label className="block text-sm text-gray-700">
              Reason
              <textarea rows={3} value={leaveForm.reason} onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })} className={input} />
            </label>
            <label className="block text-sm text-gray-700">
              Handover to (optional)
              <input value={leaveForm.handoverTo ?? ''} onChange={(e) => setLeaveForm({ ...leaveForm, handoverTo: e.target.value || undefined })} className={input} />
            </label>
            <div className="flex justify-end gap-2">
              <button onClick={() => setLeaveForm(null)} className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
              <button
                onClick={submitLeave}
                disabled={busy !== null || !leaveForm.leaveTypeId || (leaveForm.reason ?? '').trim().length < 3}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                {busy === 'leave' ? 'Submitting…' : 'Submit for approval'}
              </button>
            </div>
          </div>
        )}
      </ModalWrapper>

      <ModalWrapper isOpen={docForm !== null} onClose={() => setDocForm(null)} title="Upload a document" description="HR verifies documents you upload." size="md">
        {docForm && (
          <div className="space-y-3">
            <label className="block text-sm text-gray-700">
              Title
              <input value={docForm.title} onChange={(e) => setDocForm({ ...docForm, title: e.target.value })} className={input} placeholder="e.g. Degree certificate" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-sm text-gray-700">
                Category
                <select value={docForm.docCategory} onChange={(e) => setDocForm({ ...docForm, docCategory: e.target.value })} className={`${input} capitalize`}>
                  {DOC_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label className="block text-sm text-gray-700">
                Document number (optional)
                <input value={docForm.documentNumber} onChange={(e) => setDocForm({ ...docForm, documentNumber: e.target.value })} className={input} />
              </label>
              <label className="block text-sm text-gray-700">
                Expiry date (optional)
                <input type="date" value={docForm.expiryDate} onChange={(e) => setDocForm({ ...docForm, expiryDate: e.target.value })} className={input} />
              </label>
              <label className="block text-sm text-gray-700">
                File
                <input type="file" onChange={(e) => setDocForm({ ...docForm, file: e.target.files?.[0] ?? null })} className="mt-1 w-full text-sm" />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setDocForm(null)} className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
              <button
                onClick={uploadDoc}
                disabled={busy !== null || (docForm.title ?? '').trim().length < 2 || !docForm.file}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                {busy === 'doc' ? 'Uploading…' : 'Upload'}
              </button>
            </div>
          </div>
        )}
      </ModalWrapper>

      <ModalWrapper isOpen={requestForm !== null} onClose={() => setRequestForm(null)} title="Request a letter or certificate" size="md">
        {requestForm && (
          <div className="space-y-3">
            <label className="block text-sm text-gray-700">
              Type
              <select value={requestForm.recordType} onChange={(e) => setRequestForm({ ...requestForm, recordType: e.target.value })} className={input}>
                {CERTIFICATES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </label>
            <label className="block text-sm text-gray-700">
              Purpose
              <textarea rows={2} value={requestForm.purpose} onChange={(e) => setRequestForm({ ...requestForm, purpose: e.target.value })} className={input} placeholder="e.g. Visa application" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-sm text-gray-700">
                Addressed to (optional)
                <input value={requestForm.addressedTo} onChange={(e) => setRequestForm({ ...requestForm, addressedTo: e.target.value })} className={input} />
              </label>
              <label className="block text-sm text-gray-700">
                Delivery
                <select value={requestForm.deliveryMode} onChange={(e) => setRequestForm({ ...requestForm, deliveryMode: e.target.value })} className={input}>
                  <option value="email">Email</option>
                  <option value="print">Printed copy</option>
                  <option value="both">Both</option>
                </select>
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setRequestForm(null)} className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
              <button
                onClick={submitRequest}
                disabled={busy !== null || (requestForm.purpose ?? '').trim().length < 3}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                {busy === 'request' ? 'Sending…' : 'Send to HR'}
              </button>
            </div>
          </div>
        )}
      </ModalWrapper>

      <ModalWrapper isOpen={browseOpen} onClose={() => setBrowseOpen(false)} title="Open training programs" size="lg">
        {training && (
          <div className="space-y-2 max-h-[60vh] overflow-y-auto">
            {(training.programs ?? []).length === 0 && <p className="text-sm text-gray-500">No programs are open for enrolment right now.</p>}
            {(training.programs ?? []).map((p) => {
              const held = (training.enrollments ?? []).some((e) => e.programId === p.id && ['pending', 'approved', 'in_progress'].includes(e.status));
              const full = !!p.capacity && p.capacity > 0 && (p.enrolled ?? 0) >= p.capacity;
              return (
                <div key={p.id} className="border border-gray-200 rounded-lg p-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-gray-900">{p.title}</p>
                    <p className="text-sm text-gray-600">
                      {[p.category, p.level, p.mode, p.duration ? `${p.duration} h` : null, p.nextBatch ? `next batch ${p.nextBatch}` : null].filter(Boolean).join(' · ')}
                    </p>
                    {p.description && <p className="text-xs text-gray-500 mt-1">{p.description}</p>}
                  </div>
                  {held ? (
                    <span className="text-sm text-green-600 font-medium whitespace-nowrap">Enrolled</span>
                  ) : (
                    <button
                      onClick={() => enrol(p.id, p.title)}
                      disabled={busy !== null}
                      className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
                    >
                      {busy === `enrol-${p.id}` ? 'Enrolling…' : full ? 'Join waitlist' : 'Enrol'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </ModalWrapper>
    </div>
  );
}
