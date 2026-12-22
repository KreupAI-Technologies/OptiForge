'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Shield, AlertTriangle, CheckCircle, Clock, FileText, Calendar, Bell, TrendingUp, Activity, Download, Eye, Plus, X } from 'lucide-react';
import { HRComplianceService, type ComplianceAlert as BackendAlert, type ComplianceTracker } from '@/services/hr-compliance.service';
import { HrComplianceDocsService } from '@/services/hr-compliance-docs.service';
import { exportToCsv } from '@/lib/export';

export type ComplianceStatus = 'compliant' | 'at-risk' | 'non-compliant' | 'pending-review';
export type ComplianceCategory = 'labor-law' | 'tax' | 'statutory' | 'data-privacy' | 'safety' | 'contractual';

export interface ComplianceRequirement {
  id: string;
  category: ComplianceCategory | string;
  title: string;
  description: string;
  regulation: string;
  status: ComplianceStatus;
  dueDate: string;
  assignedTo: string;
  lastReviewDate?: string;
  nextReviewDate: string;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  evidence?: string[];
}

export interface ComplianceAlert {
  id: string;
  type: 'deadline' | 'violation' | 'renewal' | 'audit' | string;
  severity: 'info' | 'warning' | 'error' | 'critical';
  title: string;
  message: string;
  requirement: string;
  createdAt: string;
  dueDate?: string;
  acknowledged: boolean;
  href: string;
}

/** A tracked compliance item (from the compliance register) as a requirement. */
function toRequirement(t: ComplianceTracker): ComplianceRequirement {
  const status: ComplianceStatus =
    t.complianceStatus === 'compliant' ? 'compliant' : t.complianceStatus === 'non_compliant' ? 'non-compliant' : t.riskLevel === 'high' ? 'at-risk' : 'pending-review';
  return {
    id: t.id,
    category: t.category,
    title: t.complianceName,
    description: t.description ?? `${t.frequency} compliance`,
    regulation: t.actName ?? '-',
    status,
    dueDate: t.nextDueDate ?? '',
    assignedTo: t.responsiblePersonName ?? 'Unassigned',
    lastReviewDate: t.lastComplianceDate,
    nextReviewDate: t.nextDueDate ?? '-',
    riskLevel: (['low', 'medium', 'high', 'critical'].includes(t.riskLevel) ? t.riskLevel : 'low') as ComplianceRequirement['riskLevel'],
  };
}

const ALERT_HREF: Record<string, string> = {
  licence: '/hr/compliance/licenses/master',
  grievance: '/hr/compliance/diversity/grievance',
  register: '/hr/compliance/labor/tracker',
  audit: '/hr/compliance/audit/audits',
};

function toAlert(a: BackendAlert): ComplianceAlert {
  return {
    id: a.id,
    type: a.alertType === 'return' || a.alertType === 'register' ? 'deadline' : a.alertType === 'licence' ? 'renewal' : a.alertType,
    severity: a.severity === 'critical' ? 'critical' : a.severity === 'high' ? 'error' : 'warning',
    title: a.alertTitle,
    message: `${a.alertMessage}${a.actionRequired ? ` · ${a.actionRequired}` : ''}`,
    requirement: a.alertCategory,
    createdAt: a.triggerDate,
    dueDate: a.dueDate,
    acknowledged: false,
    href: a.alertType === 'return' ? `/hr/compliance/returns/${a.referenceType && a.referenceType !== 'return' ? a.referenceType : 'pf'}` : ALERT_HREF[a.alertType] ?? '/hr/hr-compliance',
  };
}

export default function ComplianceTracking() {
  const [activeTab, setActiveTab] = useState<'overview' | 'requirements' | 'alerts' | 'reports'>('overview');
  const [requirements, setRequirements] = useState<ComplianceRequirement[]>([]);
  const [alerts, setAlerts] = useState<ComplianceAlert[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ registerName: '', act: '', frequency: 'monthly', responsibility: '', nextDue: '' });
  const [saving, setSaving] = useState(false);
  const [busyReport, setBusyReport] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [trackers, live] = await Promise.all([HRComplianceService.getComplianceTrackers(), HRComplianceService.getComplianceAlerts()]);
      setRequirements(trackers.map(toRequirement));
      setAlerts(live.map(toAlert));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load compliance data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const addRequirement = async () => {
    if (!form.registerName.trim()) {
      setError('Name the requirement');
      return;
    }
    setSaving(true);
    try {
      await HrComplianceDocsService.createRegister({
        entryType: 'tracker',
        registerName: (form.registerName ?? '').trim(),
        act: form.act || undefined,
        frequency: form.frequency,
        responsibility: form.responsibility || undefined,
        nextDue: form.nextDue || undefined,
        status: 'pending',
      });
      setShowAdd(false);
      setForm({ registerName: '', act: '', frequency: 'monthly', responsibility: '', nextDue: '' });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to add the requirement');
    } finally {
      setSaving(false);
    }
  };

  const stamp = () => new Date().toISOString().slice(0, 10);
  const RISK_ORDER = { critical: 0, high: 1, medium: 2, low: 3 };
  const reports: { name: string; icon: typeof FileText; run: () => Promise<void> }[] = [
    {
      name: 'Monthly Compliance Summary',
      icon: FileText,
      run: async () => exportToCsv(`compliance-summary-${stamp()}`, requirements.map((r) => ({ requirement: r.title, regulation: r.regulation, status: r.status, risk: r.riskLevel, owner: r.assignedTo, lastDone: r.lastReviewDate ?? '', nextDue: r.nextReviewDate }))),
    },
    {
      name: 'Risk Assessment Report',
      icon: AlertTriangle,
      run: async () =>
        exportToCsv(`compliance-risk-${stamp()}`, [...requirements].sort((a, b) => RISK_ORDER[a.riskLevel] - RISK_ORDER[b.riskLevel]).map((r) => ({ requirement: r.title, risk: r.riskLevel, status: r.status, nextDue: r.nextReviewDate, owner: r.assignedTo }))),
    },
    {
      name: 'Audit Trail Report',
      icon: Activity,
      run: async () => {
        const audits = await HRComplianceService.getComplianceAudits();
        exportToCsv(`compliance-audits-${stamp()}`, audits.map((a) => ({ audit: a.auditName, type: a.auditType, auditor: a.auditorName, scheduled: a.plannedStartDate, completed: a.actualEndDate ?? '', status: a.status, findings: a.totalCheckpoints, critical: a.criticalFindings, score: a.auditScore ?? '' })));
      },
    },
    {
      name: 'Statutory Compliance Status',
      icon: Shield,
      run: async () => {
        const returns = await HRComplianceService.getStatutoryReturns();
        exportToCsv(`statutory-returns-${stamp()}`, returns.map((r) => ({ return: r.returnName, period: r.periodStart, due: r.filingDueDate, filed: r.actualFilingDate ?? '', status: r.status, challan: r.challanNumber ?? '', ack: r.acknowledgmentNumber ?? '', paid: r.amountPaid ?? '' })));
      },
    },
  ];

  const runReport = async (name: string, run: () => Promise<void>) => {
    setBusyReport(name);
    try {
      await run();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to build the report');
    } finally {
      setBusyReport(null);
    }
  };

  const getStatusColor = (status: ComplianceStatus) => {
    switch (status) {
      case 'compliant': return 'bg-green-100 text-green-800';
      case 'at-risk': return 'bg-yellow-100 text-yellow-800';
      case 'non-compliant': return 'bg-red-100 text-red-800';
      default: return 'bg-blue-100 text-blue-800';
    }
  };

  const getRiskColor = (risk: string) => {
    switch (risk) {
      case 'critical': return 'bg-red-600 text-white';
      case 'high': return 'bg-orange-600 text-white';
      case 'medium': return 'bg-yellow-600 text-white';
      default: return 'bg-green-600 text-white';
    }
  };

  const getSeverityIcon = (severity: string) => {
    switch (severity) {
      case 'critical': return <AlertTriangle className="w-5 h-5 text-red-600" />;
      case 'error': return <AlertTriangle className="w-5 h-5 text-orange-600" />;
      case 'warning': return <Clock className="w-5 h-5 text-yellow-600" />;
      default: return <Bell className="w-5 h-5 text-blue-600" />;
    }
  };

  const stats = {
    compliant: requirements.filter((r) => r.status === 'compliant').length,
    atRisk: requirements.filter((r) => r.status === 'at-risk').length,
    nonCompliant: requirements.filter((r) => r.status === 'non-compliant').length,
    score: requirements.length ? Math.round((requirements.filter((r) => r.status === 'compliant').length / requirements.length) * 100) : 0,
  };

  const input = 'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm';

  return (
    <div className="w-full h-full bg-gradient-to-br from-gray-50 via-green-50 to-emerald-50 p-3">
      <div>
        <div className="mb-3">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Compliance Tracking & Alerts</h1>
          <p className="text-gray-600">Requirements from the compliance tracker; alerts from licences, returns, grievances, registers and audits.</p>
        </div>

        {error && <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>}

        <div className="bg-white rounded-xl shadow-sm border border-gray-200 mb-3">
          <div className="flex">
            {(['overview', 'requirements', 'alerts', 'reports'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`flex-1 px-3 py-2 font-medium transition-colors ${
                  activeTab === tab ? 'text-green-600 border-b-2 border-green-600 bg-green-50' : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                }`}
              >
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-lg border border-gray-200 p-3">
          {loading && <p className="py-6 text-center text-sm text-gray-500">Loading…</p>}

          {!loading && activeTab === 'overview' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                <div className="bg-gradient-to-br from-green-50 to-emerald-50 rounded-lg p-3 border border-green-200">
                  <div className="flex items-center gap-3 mb-2"><CheckCircle className="w-5 h-5 text-green-600" /><p className="text-sm font-medium text-gray-700">Compliant</p></div>
                  <p className="text-3xl font-bold text-green-600">{stats.compliant}</p>
                </div>
                <div className="bg-gradient-to-br from-yellow-50 to-amber-50 rounded-lg p-3 border border-yellow-200">
                  <div className="flex items-center gap-3 mb-2"><Clock className="w-5 h-5 text-yellow-600" /><p className="text-sm font-medium text-gray-700">At Risk</p></div>
                  <p className="text-3xl font-bold text-yellow-600">{stats.atRisk}</p>
                </div>
                <div className="bg-gradient-to-br from-red-50 to-orange-50 rounded-lg p-3 border border-red-200">
                  <div className="flex items-center gap-3 mb-2"><AlertTriangle className="w-5 h-5 text-red-600" /><p className="text-sm font-medium text-gray-700">Non-Compliant</p></div>
                  <p className="text-3xl font-bold text-red-600">{stats.nonCompliant}</p>
                </div>
                <div className="bg-gradient-to-br from-purple-50 to-pink-50 rounded-lg p-3 border border-purple-200">
                  <div className="flex items-center gap-3 mb-2"><TrendingUp className="w-5 h-5 text-purple-600" /><p className="text-sm font-medium text-gray-700">Compliance Score</p></div>
                  <p className="text-3xl font-bold text-purple-600">{stats.score}%</p>
                </div>
              </div>

              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-2">Recent Alerts</h3>
                {alerts.length === 0 && <p className="text-sm text-gray-500">Nothing needs attention.</p>}
                <div className="space-y-3">
                  {alerts.slice(0, 3).map((alert) => (
                    <div key={alert.id} className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                      <div className="flex items-start gap-3">
                        {getSeverityIcon(alert.severity)}
                        <div className="flex-1">
                          <div className="flex items-center justify-between mb-1">
                            <h4 className="font-semibold text-gray-900">{alert.title}</h4>
                            <Link href={alert.href} className="text-sm text-blue-600 hover:text-blue-700">Open</Link>
                          </div>
                          <p className="text-sm text-gray-600">{alert.message}</p>
                          {alert.dueDate && <p className="mt-2 text-xs text-gray-500">Due: {alert.dueDate}</p>}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {!loading && activeTab === 'requirements' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-2xl font-bold text-gray-900">Compliance Requirements</h2>
                <button onClick={() => setShowAdd(true)} className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700">
                  <Plus className="w-4 h-4" />
                  Add Requirement
                </button>
              </div>

              {showAdd && (
                <div className="rounded-lg border border-green-200 bg-green-50 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-gray-900">New requirement</h3>
                    <button onClick={() => setShowAdd(false)} aria-label="Close" className="text-gray-500 hover:text-gray-700"><X className="h-4 w-4" /></button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <input className={input} placeholder="Requirement *" value={form.registerName} onChange={(e) => setForm({ ...form, registerName: e.target.value })} />
                    <input className={input} placeholder="Act / regulation" value={form.act} onChange={(e) => setForm({ ...form, act: e.target.value })} />
                    <select className={input} value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value })}>
                      {['monthly', 'quarterly', 'half-yearly', 'annual', 'weekly'].map((f) => <option key={f} value={f}>{f}</option>)}
                    </select>
                    <input className={input} placeholder="Owner" value={form.responsibility} onChange={(e) => setForm({ ...form, responsibility: e.target.value })} />
                    <input className={input} type="date" value={form.nextDue} onChange={(e) => setForm({ ...form, nextDue: e.target.value })} />
                  </div>
                  <button onClick={addRequirement} disabled={saving} className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm disabled:opacity-50">{saving ? 'Saving…' : 'Save'}</button>
                </div>
              )}

              {requirements.length === 0 && <p className="text-sm text-gray-500">No requirements tracked yet.</p>}
              {requirements.map((req) => (
                <div key={req.id} className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <h3 className="font-semibold text-gray-900">{req.title}</h3>
                        <span className={`px-2 py-1 rounded text-xs font-medium ${getRiskColor(req.riskLevel)}`}>{(req.riskLevel ?? '').toUpperCase()}</span>
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(req.status)}`}>{(req.status ?? '').replace('-', ' ').toUpperCase()}</span>
                      </div>
                      <p className="text-sm text-gray-600 mb-2">{req.description}</p>
                      <div className="flex items-center gap-2 text-sm text-gray-600">
                        <span className="flex items-center gap-1"><FileText className="w-4 h-4" />{req.regulation}</span>
                        <span className="flex items-center gap-1"><Calendar className="w-4 h-4" />Next due: {req.nextReviewDate}</span>
                        <span>Owner: {req.assignedTo}</span>
                      </div>
                    </div>
                    <Link href="/hr/compliance/labor/tracker" className="flex items-center gap-2 px-3 py-1.5 bg-blue-600 text-white rounded text-sm hover:bg-blue-700">
                      <Eye className="w-4 h-4" />
                      Details
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}

          {!loading && activeTab === 'alerts' && (
            <div className="space-y-2">
              <h2 className="text-2xl font-bold text-gray-900 mb-2">Compliance Alerts</h2>
              {alerts.length === 0 && <p className="text-sm text-gray-500">Nothing needs attention.</p>}
              {alerts.map((alert) => (
                <div
                  key={alert.id}
                  className={`rounded-lg p-3 border-l-4 ${
                    alert.severity === 'critical' ? 'bg-red-50 border-red-600' : alert.severity === 'error' ? 'bg-orange-50 border-orange-600' : 'bg-yellow-50 border-yellow-600'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {getSeverityIcon(alert.severity)}
                    <div className="flex-1">
                      <h3 className="font-semibold text-gray-900 mb-2">{alert.title}</h3>
                      <p className="text-sm text-gray-700 mb-2">{alert.message}</p>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-xs text-gray-600">
                          <span>Type: {alert.type}</span>
                          {alert.dueDate && <span>Due: {alert.dueDate}</span>}
                        </div>
                        <Link href={alert.href} className="text-sm text-blue-600 hover:text-blue-700 font-medium">Deal with it →</Link>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {!loading && activeTab === 'reports' && (
            <div className="space-y-2">
              <h2 className="text-2xl font-bold text-gray-900 mb-2">Compliance Reports</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {reports.map((report) => {
                  const Icon = report.icon;
                  return (
                    <div key={report.name} className="bg-gradient-to-br from-gray-50 to-gray-100 rounded-lg p-3 border border-gray-200">
                      <Icon className="w-8 h-8 text-green-600 mb-3" />
                      <h3 className="font-semibold text-gray-900 mb-2">{report.name}</h3>
                      <button
                        onClick={() => runReport(report.name, report.run)}
                        disabled={busyReport === report.name}
                        className="flex items-center gap-2 text-sm text-blue-600 hover:text-blue-700 font-medium disabled:opacity-50"
                      >
                        <Download className="w-4 h-4" />
                        {busyReport === report.name ? 'Building…' : 'Download CSV'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
