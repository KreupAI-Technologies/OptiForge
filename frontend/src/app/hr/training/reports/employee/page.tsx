'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { User, Search, Download, Mail, Phone, Calendar, Award, Clock, Briefcase, AlertCircle, BookOpen } from 'lucide-react';
import { HrPagesService } from '@/services/hr-pages.service';
import { exportToCsv } from '@/lib/export';

interface EmployeeRecord {
  id: string;
  name: string;
  code: string;
  role: string;
  department: string;
  email: string;
  phone: string;
  joinedDate: string;
}

interface TrainingRow {
  programName: string;
  category: string;
  startDate?: string;
  completionDate?: string;
  status: string;
  score?: number;
  hours: number;
  certificateIssued: boolean;
}

interface EmployeeTrainingReport {
  totalTrainings: number;
  completedTrainings: number;
  inProgressTrainings: number;
  totalHours: number;
  certifications: number;
  averageScore: number;
  trainings: TrainingRow[];
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

const statusClass = (status: string) => {
  const s = status.toLowerCase();
  if (s === 'completed') return 'bg-green-50 text-green-700 ring-green-600/20';
  if (s.startsWith('in')) return 'bg-blue-50 text-blue-700 ring-blue-600/20';
  if (s === 'rejected' || s === 'failed' || s === 'cancelled') return 'bg-red-50 text-red-700 ring-red-600/20';
  return 'bg-gray-50 text-gray-600 ring-gray-500/10';
};

export default function EmployeeReportsPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [report, setReport] = useState<EmployeeTrainingReport | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [reportLoading, setReportLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const raw = await HrPagesService.get<any[]>('/hr/employees');
        const mapped: EmployeeRecord[] = (Array.isArray(raw) ? raw : []).map((r) => ({
          id: String(r.id ?? ''),
          name: r.fullName ?? r.name ?? [r.firstName, r.lastName].filter(Boolean).join(' '),
          code: r.employeeCode ?? '',
          role: r.designation?.title ?? r.designationName ?? '',
          department: r.department?.name ?? r.departmentName ?? '',
          email: r.companyEmail ?? r.personalEmail ?? '',
          phone: r.mobileNumber ?? '',
          joinedDate: String(r.joiningDate ?? '').slice(0, 10),
        }));
        if (!cancelled) {
          setEmployees(mapped);
          if (mapped[0]) setSelectedId(mapped[0].id);
        }
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Failed to load employees');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setReport(null);
      return;
    }
    let cancelled = false;
    (async () => {
      setReportLoading(true);
      setLoadError(null);
      try {
        const data = await HrPagesService.get<EmployeeTrainingReport>(`/hr/training-reports/employee/${selectedId}`);
        if (!cancelled) setReport(data);
      } catch (err) {
        if (!cancelled) {
          setReport(null);
          setLoadError(err instanceof Error ? err.message : 'Failed to load the training report');
        }
      } finally {
        if (!cancelled) setReportLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  const matches = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter((e) => `${e.name} ${e.code} ${e.department}`.toLowerCase().includes(q));
  }, [employees, searchTerm]);

  const employee = employees.find((e) => e.id === selectedId) ?? null;
  const trainings = report?.trainings ?? [];

  const handleExport = () => {
    if (!employee || trainings.length === 0) return;
    exportToCsv(
      `training-profile-${(employee.name ?? '').replace(/\s+/g, '-').toLowerCase()}`,
      trainings.map((t) => ({
        employee: employee.name,
        department: employee.department,
        course: t.programName,
        category: t.category,
        started: t.startDate ?? '',
        completed: t.completionDate ?? '',
        status: t.status,
        score: t.score ?? '',
        hours: t.hours,
        certificate: t.certificateIssued ? 'Yes' : 'No',
      })),
    );
  };

  return (
    <div className="p-6 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <User className="h-8 w-8 text-purple-600" />
            Employee Training Reports
          </h1>
          <p className="text-gray-500 mt-1">Individual training profiles and history</p>
        </div>
        <div className="flex gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
            <input
              type="text"
              placeholder="Search employee..."
              className="pl-10 pr-4 py-2 border border-gray-300 rounded-lg text-sm w-56 focus:ring-2 focus:ring-purple-500 outline-none"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm w-64"
            aria-label="Employee"
          >
            {matches.length === 0 && <option value="">No employees</option>}
            {matches.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
                {e.code ? ` (${e.code})` : ''}
              </option>
            ))}
          </select>
          <button
            onClick={handleExport}
            disabled={!employee || trainings.length === 0}
            className="inline-flex items-center px-4 py-2 bg-white border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 shadow-sm disabled:opacity-50"
          >
            <Download className="w-4 h-4 mr-2" />
            Export Profile
          </button>
        </div>
      </div>

      {(isLoading || reportLoading) && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          {isLoading ? 'Loading employees…' : 'Loading training record…'}
        </div>
      )}
      {loadError && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      {!isLoading && !employee && !loadError && (
        <div className="rounded-xl border border-gray-200 bg-white p-6 text-center text-sm text-gray-500">No employees found.</div>
      )}

      {employee && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-3">
            <div className="flex flex-col items-center">
              <div className="w-20 h-20 rounded-full bg-purple-100 flex items-center justify-center text-2xl font-bold text-purple-600 mb-2">
                {initials(employee.name)}
              </div>
              <h2 className="text-xl font-bold text-gray-900">{employee.name}</h2>
              <p className="text-purple-600 font-medium">{employee.role || '—'}</p>
              <div className="w-full mt-4 space-y-2 text-sm text-gray-600">
                <div className="flex items-center"><Briefcase className="w-4 h-4 mr-3 text-gray-400" />{employee.department || '—'}</div>
                <div className="flex items-center"><Mail className="w-4 h-4 mr-3 text-gray-400" />{employee.email || '—'}</div>
                <div className="flex items-center"><Phone className="w-4 h-4 mr-3 text-gray-400" />{employee.phone || '—'}</div>
                <div className="flex items-center"><Calendar className="w-4 h-4 mr-3 text-gray-400" />{employee.joinedDate ? `Joined ${employee.joinedDate}` : 'Joining date not recorded'}</div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-2 grid grid-cols-2 md:grid-cols-3 gap-3 content-start">
            {[
              { label: 'Trainings', value: report?.totalTrainings ?? 0, icon: BookOpen },
              { label: 'Completed', value: report?.completedTrainings ?? 0, icon: Award },
              { label: 'In progress', value: report?.inProgressTrainings ?? 0, icon: Clock },
              { label: 'Training hours', value: report?.totalHours ?? 0, icon: Clock },
              { label: 'Certificates', value: report?.certifications ?? 0, icon: Award },
              { label: 'Average score', value: report && report.averageScore ? `${report.averageScore}%` : '—', icon: Award },
            ].map((k) => (
              <div key={k.label} className="bg-white rounded-xl border border-gray-200 shadow-sm p-3">
                <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-gray-500">
                  <k.icon className="w-4 h-4" />
                  {k.label}
                </div>
                <p className="text-2xl font-bold text-gray-900 mt-1">{k.value}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {employee && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm">
          <div className="p-3 border-b border-gray-200">
            <h3 className="text-lg font-bold text-gray-900">Training History</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-gray-600">
              <thead className="bg-gray-50 text-xs uppercase font-semibold text-gray-500">
                <tr>
                  <th className="px-3 py-2">Course</th>
                  <th className="px-3 py-2">Category</th>
                  <th className="px-3 py-2">Started</th>
                  <th className="px-3 py-2">Completed</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Score</th>
                  <th className="px-3 py-2 text-right">Hours</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {trainings.length === 0 && !reportLoading && (
                  <tr>
                    <td colSpan={7} className="px-3 py-6 text-center text-gray-500">No training enrolments for this employee.</td>
                  </tr>
                )}
                {trainings.map((t, i) => (
                  <tr key={`${t.programName}-${i}`} className="hover:bg-gray-50">
                    <td className="px-3 py-2 font-medium text-gray-900">
                      {t.programName || '—'}
                      {t.certificateIssued && <Award className="inline w-4 h-4 ml-1 text-amber-500" aria-label="Certificate" />}
                    </td>
                    <td className="px-3 py-2">{t.category || '—'}</td>
                    <td className="px-3 py-2 text-gray-500">{t.startDate || '—'}</td>
                    <td className="px-3 py-2 text-gray-500">{t.completionDate || '—'}</td>
                    <td className="px-3 py-2">
                      <span className={`inline-flex items-center rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset capitalize ${statusClass(t.status)}`}>
                        {t.status}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-gray-900">{t.score === undefined ? '—' : `${t.score}%`}</td>
                    <td className="px-3 py-2 text-right font-medium">{t.hours}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
