'use client';

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useState, useMemo, useEffect, useCallback } from 'react';
import { AlertCircle, Search, Eye, FileText } from 'lucide-react';
import { HrComplianceDocsService, PolicyViolation as PolicyViolationDto } from '@/services/hr-compliance-docs.service';

interface PolicyViolation {
  id: string;
  employeeId: string;
  employeeName: string;
  department: string;
  violationType: 'code_of_conduct' | 'attendance' | 'safety' | 'security' | 'harassment' | 'other';
  policyViolated: string;
  reportedDate: string;
  incidentDate: string;
  reportedBy: string;
  severity: 'minor' | 'moderate' | 'serious' | 'critical';
  status: 'reported' | 'under_investigation' | 'resolved' | 'escalated';
  investigationAssignedTo?: string;
  description: string;
  actionTaken?: string;
  remarks?: string;
}

export default function Page() {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSeverity, setSelectedSeverity] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [items, setItems] = useState<PolicyViolation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const rows = await HrComplianceDocsService.getPolicyViolations();
      const mapped: PolicyViolation[] = rows.map((r: PolicyViolationDto) => ({
        id: r.id,
        employeeId: r.employeeId || '',
        employeeName: r.employeeName || '',
        department: r.department || '',
        violationType: (r.violationType as PolicyViolation['violationType']) || 'other',
        policyViolated: r.policyName || '',
        reportedDate: r.reportedDate || '',
        incidentDate: r.violationDate || '',
        reportedBy: r.reportedBy || '',
        severity: (r.severity as PolicyViolation['severity']) || 'minor',
        status: (r.status as PolicyViolation['status']) || 'reported',
        investigationAssignedTo: r.meta?.investigationAssignedTo,
        description: r.description || '',
        actionTaken: r.actionTaken,
        remarks: r.remarks,
      }));
      setItems(mapped);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load policy violations');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [detailViolation, setDetailViolation] = useState<PolicyViolation | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<{ employeeName: string; employeeId: string; department: string; policyName: string; violationType: string; severity: string; violationDate: string; reportedBy: string; description: string; status: string }>({
    employeeName: '', employeeId: '', department: '', policyName: '', violationType: '', severity: 'low', violationDate: '', reportedBy: '', description: '', status: 'open',
  });

  const handleSave = async () => {
    try {
      setSaving(true);
      await HrComplianceDocsService.createPolicyViolation({
        employeeName: form.employeeName,
        employeeId: form.employeeId || undefined,
        department: form.department || undefined,
        policyName: form.policyName || undefined,
        violationType: form.violationType || undefined,
        severity: form.severity || undefined,
        violationDate: form.violationDate || undefined,
        reportedBy: form.reportedBy || undefined,
        description: form.description || undefined,
        status: form.status || undefined,
      });
      setShowAdd(false);
      setForm({ employeeName: '', employeeId: '', department: '', policyName: '', violationType: '', severity: 'low', violationDate: '', reportedBy: '', description: '', status: 'open' });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to report violation');
    } finally {
      setSaving(false);
    }
  };

  const handleStartInvestigation = async (id: string) => {
    try {
      setUpdatingId(id);
      await HrComplianceDocsService.updatePolicyViolation(id, { status: 'under_investigation' });
      setItems(prev => prev.map(v => v.id === id ? { ...v, status: 'under_investigation' } : v));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to start investigation');
    } finally {
      setUpdatingId(null);
    }
  };

  const sourceViolations = items;

  const filteredViolations = useMemo(() => {
    return sourceViolations.filter(violation => {
      const matchesSearch = (violation.employeeName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                           (violation.employeeId ?? '').toLowerCase().includes(searchTerm.toLowerCase());
      const matchesSeverity = selectedSeverity === 'all' || violation.severity === selectedSeverity;
      const matchesStatus = selectedStatus === 'all' || violation.status === selectedStatus;
      return matchesSearch && matchesSeverity && matchesStatus;
    });
  }, [searchTerm, selectedSeverity, selectedStatus, sourceViolations]);

  const stats = {
    total: sourceViolations.length,
    critical: sourceViolations.filter(v => v.severity === 'critical').length,
    underInvestigation: sourceViolations.filter(v => v.status === 'under_investigation').length,
    resolved: sourceViolations.filter(v => v.status === 'resolved').length
  };

  const severityColors = {
    minor: 'bg-blue-100 text-blue-700 border-blue-300',
    moderate: 'bg-yellow-100 text-yellow-700 border-yellow-300',
    serious: 'bg-orange-100 text-orange-700 border-orange-300',
    critical: 'bg-red-100 text-red-700 border-red-300'
  };

  const statusColors = {
    reported: 'bg-blue-100 text-blue-700',
    under_investigation: 'bg-yellow-100 text-yellow-700',
    resolved: 'bg-green-100 text-green-700',
    escalated: 'bg-red-100 text-red-700'
  };

  return (
    <div className="p-3">
      <div className="mb-2 flex items-start justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-red-600" />
            Policy Violations Tracking
          </h1>
          <p className="text-sm text-gray-600 mt-1">Monitor and manage policy violations and misconduct</p>
        </div>
        <Button
          variant="destructive"
          onClick={() => setShowAdd(true)}
        >
          Report Violation
        </Button>
      </div>

      {loading && (
        <div className="mb-2 text-sm text-gray-500">Loading policy violations…</div>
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
              <p className="text-xs font-semibold text-gray-600">Total Violations</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.total}</p>
            </div>
            <AlertCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Critical</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.critical}</p>
            </div>
            <AlertCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Investigating</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.underInvestigation}</p>
            </div>
            <Eye className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Resolved</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.resolved}</p>
            </div>
            <FileText className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div className="relative">
            <label className="block text-sm font-medium text-gray-700 mb-1">Search</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search employee..."
                className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Severity</label>
            <select value={selectedSeverity} onChange={(e) => setSelectedSeverity(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="all">All Severity</option>
              <option value="minor">Minor</option>
              <option value="moderate">Moderate</option>
              <option value="serious">Serious</option>
              <option value="critical">Critical</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
            <select value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="all">All Status</option>
              <option value="reported">Reported</option>
              <option value="under_investigation">Under Investigation</option>
              <option value="resolved">Resolved</option>
              <option value="escalated">Escalated</option>
            </select>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        {filteredViolations.map((violation) => (
          <div key={violation.id} className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-start justify-between mb-2">
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-2">
                  <h3 className="text-sm font-semibold text-gray-900">{violation.policyViolated}</h3>
                  <span className={`px-1.5 py-0.5 text-xs font-semibold rounded border-2 ${severityColors[violation.severity]}`}>
                    {(violation.severity ?? '').toUpperCase()}
                  </span>
                  <span className={`px-2 py-1 text-xs font-medium rounded ${statusColors[violation.status]}`}>
                    {(violation.status ?? '').replace('_', ' ').toUpperCase()}
                  </span>
                </div>
                <p className="text-sm text-gray-700 font-medium">{violation.employeeName} ({violation.employeeId})</p>
                <p className="text-xs text-gray-600">Department: {violation.department}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-2">
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-xs text-gray-600 font-medium mb-1">Incident Date</p>
                <p className="text-sm font-semibold text-gray-900">
                  {dateText(violation.incidentDate, 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                </p>
              </div>
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-xs text-gray-600 font-medium mb-1">Reported Date</p>
                <p className="text-sm font-semibold text-gray-900">
                  {dateText(violation.reportedDate, 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                </p>
              </div>
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-xs text-gray-600 font-medium mb-1">Reported By</p>
                <p className="text-sm font-semibold text-gray-900">{violation.reportedBy}</p>
              </div>
            </div>

            <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-2">
              <p className="text-xs text-red-600 font-medium mb-1">Description</p>
              <p className="text-sm text-red-900">{violation.description}</p>
            </div>

            {violation.investigationAssignedTo && (
              <div className="bg-blue-50 rounded-lg p-3 border border-blue-200 mb-2">
                <p className="text-xs text-blue-600 font-medium mb-1">Investigation Assigned To</p>
                <p className="text-sm text-blue-900">{violation.investigationAssignedTo}</p>
              </div>
            )}

            {violation.actionTaken && (
              <div className="bg-green-50 border border-green-200 rounded-lg p-3 mb-2">
                <p className="text-xs text-green-600 font-medium mb-1">Action Taken</p>
                <p className="text-sm text-green-900">{violation.actionTaken}</p>
              </div>
            )}

            {violation.remarks && (
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 mb-2">
                <p className="text-xs text-yellow-600 font-medium mb-1">Remarks</p>
                <p className="text-sm text-yellow-900">{violation.remarks}</p>
              </div>
            )}

            <div className="flex gap-2">
              <Button variant="destructive" onClick={() => setDetailViolation(violation)}>
                <Eye />
                View Full Report
              </Button>
              {violation.status === 'reported' && (
                <Button
                  onClick={() => handleStartInvestigation(violation.id)}
                  disabled={updatingId === violation.id}
                >
                  {updatingId === violation.id ? 'Starting...' : 'Start Investigation'}
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>

      {detailViolation && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg w-full max-w-lg max-h-[90vh] overflow-y-auto p-3">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-base font-semibold text-gray-900">Violation Report — {detailViolation.employeeName}</h2>
              <button onClick={() => setDetailViolation(null)} className="text-gray-500 hover:text-gray-700 text-xl font-semibold">&times;</button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm mb-2">
              <div><span className="text-gray-500">Employee ID:</span> <span className="font-medium text-gray-900">{detailViolation.employeeId}</span></div>
              <div><span className="text-gray-500">Department:</span> <span className="font-medium text-gray-900">{detailViolation.department}</span></div>
              <div><span className="text-gray-500">Violation Type:</span> <span className="font-medium text-gray-900">{(detailViolation.violationType ?? '').replace(/_/g, ' ')}</span></div>
              <div><span className="text-gray-500">Policy Violated:</span> <span className="font-medium text-gray-900">{detailViolation.policyViolated}</span></div>
              <div><span className="text-gray-500">Severity:</span> <span className="font-medium text-gray-900">{detailViolation.severity}</span></div>
              <div><span className="text-gray-500">Status:</span> <span className="font-medium text-gray-900">{detailViolation.status}</span></div>
              <div><span className="text-gray-500">Incident Date:</span> <span className="font-medium text-gray-900">{detailViolation.incidentDate}</span></div>
              <div><span className="text-gray-500">Reported Date:</span> <span className="font-medium text-gray-900">{detailViolation.reportedDate}</span></div>
              <div><span className="text-gray-500">Reported By:</span> <span className="font-medium text-gray-900">{detailViolation.reportedBy}</span></div>
              {detailViolation.investigationAssignedTo && <div><span className="text-gray-500">Investigation:</span> <span className="font-medium text-gray-900">{detailViolation.investigationAssignedTo}</span></div>}
            </div>
            <div className="bg-red-50 rounded-lg p-3 border border-red-200 mb-2">
              <p className="text-xs text-red-600 font-medium mb-1">Description</p>
              <p className="text-sm text-red-900">{detailViolation.description}</p>
            </div>
            {detailViolation.actionTaken && (
              <div className="bg-green-50 rounded-lg p-3 border border-green-200 mb-2">
                <p className="text-xs text-green-600 font-medium mb-1">Action Taken</p>
                <p className="text-sm text-green-900">{detailViolation.actionTaken}</p>
              </div>
            )}
            {detailViolation.remarks && (
              <div className="bg-yellow-50 rounded-lg p-3 border border-yellow-200 mb-2">
                <p className="text-xs text-yellow-600 font-medium mb-1">Remarks</p>
                <p className="text-sm text-yellow-900">{detailViolation.remarks}</p>
              </div>
            )}
            <div className="flex justify-end mt-3">
              <Button variant="outline" onClick={() => setDetailViolation(null)}>Close</Button>
            </div>
          </div>
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg w-full max-w-lg max-h-[90vh] overflow-y-auto p-3">
            <h2 className="text-base font-semibold text-gray-900 mb-2">Report Violation</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Employee Name</label>
                <input type="text" value={form.employeeName} onChange={(e) => setForm({ ...form, employeeName: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Employee ID</label>
                <input type="text" value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Department</label>
                <input type="text" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Policy Name</label>
                <input type="text" value={form.policyName} onChange={(e) => setForm({ ...form, policyName: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Violation Type</label>
                <input type="text" value={form.violationType} onChange={(e) => setForm({ ...form, violationType: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Severity</label>
                <select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Violation Date</label>
                <input type="date" value={form.violationDate} onChange={(e) => setForm({ ...form, violationDate: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Reported By</label>
                <input type="text" value={form.reportedBy} onChange={(e) => setForm({ ...form, reportedBy: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                  <option value="open">Open</option>
                  <option value="under_investigation">Under Investigation</option>
                  <option value="resolved">Resolved</option>
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-3">
              <Button variant="outline" onClick={() => setShowAdd(false)}>Cancel</Button>
              <Button variant="destructive" onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : 'Save'}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
