'use client';

import { Button } from '@/components/ui/button';
import { dateText, percentOf } from '@/lib/date-text';
import { useState, useEffect, useCallback } from 'react';
import { Heart, Download, Upload, CheckCircle, AlertCircle, Clock, FileText } from 'lucide-react';
import { HrComplianceDocsService, ComplianceReturn } from '@/services/hr-compliance-docs.service';
import { neutralizeCsvFormulas } from '@/lib/csv';
import { openUrl } from '@/lib/safe-url';

interface ESIReturn {
  id: string;
  returnMonth: string;
  returnPeriod: string;
  establishment: string;
  esiCode: string;
  dueDate: string;
  filingDate?: string;
  status: 'draft' | 'filed' | 'filed_late' | 'overdue' | 'pending_approval';
  totalEmployees: number;
  coveredEmployees: number;
  grossWages: number;
  employeeContribution: number;
  employerContribution: number;
  totalContribution: number;
  challanNumber?: string;
  challanDate?: string;
  branch: string;
  remarks?: string;
}

export default function Page() {
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth());
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [esiReturns, setEsiReturns] = useState<ESIReturn[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const rows = await HrComplianceDocsService.getReturns('esi');
      const mapped: ESIReturn[] = rows.map((r: ComplianceReturn) => ({
        id: r.id,
        returnMonth: r.returnMonth || '',
        returnPeriod: r.returnPeriod || '',
        establishment: r.establishment || '',
        esiCode: r.registrationNumber || '',
        dueDate: r.dueDate || '',
        filingDate: r.filingDate,
        status: (r.status as ESIReturn['status']) || 'draft',
        totalEmployees: r.totalEmployees ?? 0,
        coveredEmployees: r.coveredEmployees ?? 0,
        grossWages: r.grossWages ?? 0,
        employeeContribution: r.employeeContribution ?? 0,
        employerContribution: r.employerContribution ?? 0,
        totalContribution: r.totalContribution ?? 0,
        challanNumber: r.challanNumber,
        challanDate: r.challanDate,
        branch: r.branch || '',
        remarks: r.remarks,
      }));
      setEsiReturns(mapped);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load ESI returns');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({ status: 'draft' });

  const handleCreate = async () => {
    try {
      setSaving(true);
      await HrComplianceDocsService.createReturn({
        returnType: 'esi',
        status: 'draft',
        returnMonth: form.returnMonth || undefined,
        establishment: form.establishment || undefined,
        registrationNumber: form.registrationNumber || undefined,
        dueDate: form.dueDate || undefined,
        totalEmployees: form.totalEmployees ? Number(form.totalEmployees) : undefined,
        coveredEmployees: form.coveredEmployees ? Number(form.coveredEmployees) : undefined,
        employeeContribution: form.employeeContribution ? Number(form.employeeContribution) : undefined,
        employerContribution: form.employerContribution ? Number(form.employerContribution) : undefined,
      });
      setShowAdd(false);
      setForm({ status: 'draft' });
      await load();
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create return');
    } finally {
      setSaving(false);
    }
  };

  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [detailReturn, setDetailReturn] = useState<ESIReturn | null>(null);

  const handleDownloadReturn = (r: ESIReturn) => {
    const url = (r as any).documentUrl || (r as any).fileUrl || (r as any).url;
    if (url) { openUrl(url, '_blank'); return; }
    const escape = (v: string) => `"${(String(v) ?? '').replace(/"/g, '""')}"`;
    const headers = ['Period', 'Establishment', 'ESI Code', 'Branch', 'Due Date', 'Filing Date', 'Status', 'Total Employees', 'Covered Employees', 'Gross Wages', 'Employee Contribution', 'Employer Contribution', 'Total Contribution', 'Challan Number'];
    const row = [r.returnPeriod, r.establishment, r.esiCode, r.branch, r.dueDate, r.filingDate ?? '', r.status, String(r.totalEmployees), String(r.coveredEmployees), String(r.grossWages), String(r.employeeContribution), String(r.employerContribution), String(r.totalContribution), r.challanNumber ?? ''];
    const csv = [headers.map(escape).join(','), row.map(escape).join(',')].join('\n');
    const blob = new Blob([neutralizeCsvFormulas(csv)], { type: 'text/csv;charset=utf-8;' });
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = `esi-return-${r.returnPeriod || r.id}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(blobUrl);
  };

  const handleSubmitReturn = async (id: string) => {
    try {
      setSubmittingId(id);
      const updated = await HrComplianceDocsService.submitReturn(id, HrComplianceDocsService.askFilingReference());
      setEsiReturns(prev =>
        prev.map(r =>
          r.id === id
            ? { ...r, status: (updated.status === 'filed_late' ? 'filed_late' : 'filed'), filingDate: updated.filingDate || new Date().toISOString().slice(0, 10) }
            : r,
        ),
      );
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to submit return');
    } finally {
      setSubmittingId(null);
    }
  };

  const sourceESIReturns = esiReturns;

  const filteredReturns = sourceESIReturns.filter(ret => {
    const returnDate = new Date(ret.returnMonth);
    const matchesMonth = returnDate.getMonth() === selectedMonth;
    const matchesYear = returnDate.getFullYear() === selectedYear;
    const matchesStatus = selectedStatus === 'all' || ret.status === selectedStatus;
    return matchesMonth && matchesYear && matchesStatus;
  });

  const stats = {
    totalReturns: sourceESIReturns.length,
    filed: sourceESIReturns.filter(r => r.status === 'filed' || r.status === 'filed_late').length,
    pending: sourceESIReturns.filter(r => r.status === 'pending_approval' || r.status === 'draft').length,
    overdue: sourceESIReturns.filter(r => r.status === 'overdue').length
  };

  const statusColors = {
    filed: 'bg-green-100 text-green-700 border-green-300',
    filed_late: 'bg-amber-100 text-amber-700 border-amber-300',
    draft: 'bg-gray-100 text-gray-700 border-gray-300',
    overdue: 'bg-red-100 text-red-700 border-red-300',
    pending_approval: 'bg-yellow-100 text-yellow-700 border-yellow-300'
  };

  const statusIcons = {
    filed: CheckCircle,
    filed_late: CheckCircle,
    draft: FileText,
    overdue: AlertCircle,
    pending_approval: Clock
  };

  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const years = [1, 0, -1, -2].map((n) => new Date().getFullYear() + n);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(amount);
  };

  return (
    <div className="p-3">
      <div className="mb-2 flex items-start justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
            ESI Returns Filing
          </h1>
          <p className="text-sm text-gray-600 mt-1">Employee State Insurance monthly contribution returns</p>
        </div>
        <Button
          variant="destructive"
          onClick={() => setShowAdd(true)}
          className="shrink-0"
        >
          <FileText />
          New Return
        </Button>
      </div>

      {loading && (
        <div className="mb-2 text-sm text-gray-500">Loading ESI returns…</div>
      )}
      {error && (
        <div className="mb-2 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Total Returns</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.totalReturns}</p>
              <p className="text-xs text-gray-600 mt-1">Monthly returns</p>
            </div>
            <Heart className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Filed</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.filed}</p>
              <p className="text-xs text-gray-600 mt-1">Successfully filed</p>
            </div>
            <CheckCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Pending</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.pending}</p>
              <p className="text-xs text-gray-600 mt-1">Awaiting action</p>
            </div>
            <Clock className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Overdue</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.overdue}</p>
              <p className="text-xs text-gray-600 mt-1">Past due date</p>
            </div>
            <AlertCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Month</label>
            <select value={selectedMonth} onChange={(e) => setSelectedMonth(parseInt(e.target.value))} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              {months.map((month, index) => (
                <option key={index} value={index}>{month}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Year</label>
            <select value={selectedYear} onChange={(e) => setSelectedYear(parseInt(e.target.value))} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              {years.map(year => (
                <option key={year} value={year}>{year}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
            <select value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="all">All Status</option>
              <option value="filed">Filed</option>
              <option value="filed_late">Filed late</option>
              <option value="pending_approval">Pending Approval</option>
              <option value="draft">Draft</option>
              <option value="overdue">Overdue</option>
            </select>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        {filteredReturns.length > 0 ? (
          filteredReturns.map((esiReturn) => {
            const StatusIcon = statusIcons[esiReturn.status] ?? FileText;
            return (
              <div key={esiReturn.id} className="bg-white rounded-lg border border-gray-200 p-3">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <h3 className="text-sm font-semibold text-gray-900">ESI Return - {esiReturn.returnPeriod}</h3>
                      <span className={`px-1.5 py-0.5 text-xs font-semibold rounded border-2 flex items-center gap-1 ${statusColors[esiReturn.status]}`}>
                        <StatusIcon className="h-3 w-3" />
                        {(esiReturn.status ?? '').replace('_', ' ').toUpperCase()}
                      </span>
                    </div>
                    <p className="text-sm text-gray-700 font-medium">{esiReturn.establishment}</p>
                    <p className="text-xs text-gray-600">ESI Code: {esiReturn.esiCode}</p>
                    <p className="text-xs text-gray-600">Branch: {esiReturn.branch}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-600 font-medium mb-1">Due Date</p>
                    <p className="text-sm font-semibold text-gray-900">
                      {dateText(esiReturn.dueDate, 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </p>
                  </div>
                  {esiReturn.filingDate && (
                    <div className="bg-gray-50 rounded-lg p-3">
                      <p className="text-xs text-gray-600 font-medium mb-1">Filing Date</p>
                      <p className="text-sm font-semibold text-gray-900">
                        {dateText(esiReturn.filingDate, 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </p>
                    </div>
                  )}
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-600 font-medium mb-1">Total Employees</p>
                    <p className="text-sm font-semibold text-gray-900">{esiReturn.totalEmployees}</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-600 font-medium mb-1">Covered Employees</p>
                    <p className="text-sm font-semibold text-gray-900">{esiReturn.coveredEmployees}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-2">
                  <div className="bg-blue-50 rounded-lg p-3 border border-blue-200">
                    <p className="text-xs text-blue-600 font-medium mb-1">Gross Wages</p>
                    <p className="text-base font-semibold text-blue-900">{formatCurrency(esiReturn.grossWages)}</p>
                  </div>
                  <div className="bg-teal-50 rounded-lg p-3 border border-teal-200">
                    <p className="text-xs text-teal-600 font-medium mb-1">Employee Contribution</p>
                    <p className="text-base font-semibold text-teal-900">{formatCurrency(esiReturn.employeeContribution)}</p>
                  </div>
                  <div className="bg-purple-50 rounded-lg p-3 border border-purple-200">
                    <p className="text-xs text-purple-600 font-medium mb-1">Employer Contribution</p>
                    <p className="text-base font-semibold text-purple-900">{formatCurrency(esiReturn.employerContribution)}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-2">
                  <div className="bg-green-50 rounded-lg p-3 border border-green-200">
                    <p className="text-xs text-green-600 font-medium mb-1">Total Contribution</p>
                    <p className="text-base font-semibold text-green-900">{formatCurrency(esiReturn.totalContribution)}</p>
                  </div>
                  {esiReturn.challanNumber && (
                    <div className="bg-gray-50 rounded-lg p-3">
                      <p className="text-xs text-gray-600 font-medium mb-1">Challan Number</p>
                      <p className="text-sm font-semibold text-gray-900">{esiReturn.challanNumber}</p>
                      {esiReturn.challanDate && (
                        <p className="text-xs text-gray-600 mt-1">
                          Date: {dateText(esiReturn.challanDate, 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div className="bg-pink-50 rounded-lg p-3 border border-pink-200 mb-2">
                  <p className="text-xs text-pink-600 font-medium mb-2">Coverage Ratio</p>
                  <div className="flex items-center justify-between">
                    <p className="text-base font-semibold text-pink-900">{esiReturn.coveredEmployees} / {esiReturn.totalEmployees}</p>
                    <p className="text-sm font-semibold text-pink-700">{percentOf(esiReturn.coveredEmployees, esiReturn.totalEmployees)}%</p>
                  </div>
                  <div className="bg-pink-200 rounded-full h-2 mt-2">
                    <div className="bg-pink-600 rounded-full h-2" style={{ width: `${(esiReturn.coveredEmployees / (esiReturn.totalEmployees || 1)) * 100}%` }}></div>
                  </div>
                </div>

                {esiReturn.remarks && (
                  <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 mb-2">
                    <p className="text-xs text-yellow-600 font-medium mb-1">Remarks</p>
                    <p className="text-sm text-yellow-900">{esiReturn.remarks}</p>
                  </div>
                )}

                <div className="flex gap-2">
                  <Button onClick={() => setDetailReturn(esiReturn)}>
                    <FileText />
                    View Details
                  </Button>
                  <Button variant="outline" onClick={() => handleDownloadReturn(esiReturn)}>
                    <Download />
                    Download Return
                  </Button>
                  {esiReturn.status === 'draft' && (
                    <Button
                      onClick={() => handleSubmitReturn(esiReturn.id)}
                      disabled={submittingId === esiReturn.id}
                    >
                      <Upload />
                      {submittingId === esiReturn.id ? 'Submitting...' : 'Submit Return'}
                    </Button>
                  )}
                </div>
              </div>
            );
          })
        ) : (
          <div className="text-center py-6 bg-white rounded-lg border border-gray-200">
            <Heart className="h-5 w-5 text-gray-400 mb-2" />
            <h3 className="text-sm font-semibold text-gray-900 mb-2">No returns found</h3>
            <p className="text-gray-600">No ESI returns for the selected filters</p>
          </div>
        )}
      </div>

      {detailReturn && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg w-full max-w-lg max-h-[90vh] overflow-y-auto p-3">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-base font-semibold text-gray-900">ESI Return — {detailReturn.returnPeriod || detailReturn.returnMonth}</h2>
              <button onClick={() => setDetailReturn(null)} className="text-gray-500 hover:text-gray-700 text-xl font-semibold">&times;</button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm mb-2">
              <div><span className="text-gray-500">Establishment:</span> <span className="font-medium text-gray-900">{detailReturn.establishment}</span></div>
              <div><span className="text-gray-500">ESI Code:</span> <span className="font-medium text-gray-900">{detailReturn.esiCode}</span></div>
              <div><span className="text-gray-500">Branch:</span> <span className="font-medium text-gray-900">{detailReturn.branch}</span></div>
              <div><span className="text-gray-500">Status:</span> <span className="font-medium text-gray-900">{detailReturn.status}</span></div>
              <div><span className="text-gray-500">Due Date:</span> <span className="font-medium text-gray-900">{detailReturn.dueDate}</span></div>
              {detailReturn.filingDate && <div><span className="text-gray-500">Filing Date:</span> <span className="font-medium text-gray-900">{detailReturn.filingDate}</span></div>}
              <div><span className="text-gray-500">Total Employees:</span> <span className="font-medium text-gray-900">{detailReturn.totalEmployees}</span></div>
              <div><span className="text-gray-500">Covered Employees:</span> <span className="font-medium text-gray-900">{detailReturn.coveredEmployees}</span></div>
              <div><span className="text-gray-500">Gross Wages:</span> <span className="font-medium text-gray-900">₹{(detailReturn.grossWages ?? 0).toLocaleString()}</span></div>
              <div><span className="text-gray-500">Employee Contribution:</span> <span className="font-medium text-gray-900">₹{(detailReturn.employeeContribution ?? 0).toLocaleString()}</span></div>
              <div><span className="text-gray-500">Employer Contribution:</span> <span className="font-medium text-gray-900">₹{(detailReturn.employerContribution ?? 0).toLocaleString()}</span></div>
              <div><span className="text-gray-500">Total Contribution:</span> <span className="font-medium text-gray-900">₹{(detailReturn.totalContribution ?? 0).toLocaleString()}</span></div>
              {detailReturn.challanNumber && <div><span className="text-gray-500">Challan Number:</span> <span className="font-medium text-gray-900">{detailReturn.challanNumber}</span></div>}
            </div>
            {detailReturn.remarks && (
              <div className="bg-yellow-50 rounded-lg p-3 border border-yellow-200 mb-2">
                <p className="text-xs text-yellow-600 font-medium mb-1">Remarks</p>
                <p className="text-sm text-yellow-900">{detailReturn.remarks}</p>
              </div>
            )}
            <div className="flex justify-end mt-3">
              <Button variant="outline" onClick={() => setDetailReturn(null)}>Close</Button>
            </div>
          </div>
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="bg-white rounded-lg border border-gray-200 w-full max-w-lg max-h-[90vh] overflow-y-auto p-3">
            <h2 className="text-base font-semibold text-gray-900 mb-2">New ESI Return</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Return Month</label>
                <input type="month" value={form.returnMonth || ''} onChange={(e) => setForm({ ...form, returnMonth: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Establishment</label>
                <input type="text" value={form.establishment || ''} onChange={(e) => setForm({ ...form, establishment: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Registration Number</label>
                <input type="text" value={form.registrationNumber || ''} onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Due Date</label>
                <input type="date" value={form.dueDate || ''} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Total Employees</label>
                <input type="number" value={form.totalEmployees || ''} onChange={(e) => setForm({ ...form, totalEmployees: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Covered Employees</label>
                <input type="number" value={form.coveredEmployees || ''} onChange={(e) => setForm({ ...form, coveredEmployees: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Employee Contribution</label>
                <input type="number" value={form.employeeContribution || ''} onChange={(e) => setForm({ ...form, employeeContribution: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Employer Contribution</label>
                <input type="number" value={form.employerContribution || ''} onChange={(e) => setForm({ ...form, employerContribution: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                <select value={form.status || 'draft'} onChange={(e) => setForm({ ...form, status: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                  <option value="draft">Draft</option>
                  <option value="filed">Filed</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-3">
              <Button variant="outline" onClick={() => setShowAdd(false)}>Cancel</Button>
              <Button variant="destructive" onClick={handleCreate} disabled={saving}>{saving ? 'Saving...' : 'Save'}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
