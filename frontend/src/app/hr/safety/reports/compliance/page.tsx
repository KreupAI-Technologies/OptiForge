'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { exportToCsv } from '@/lib/export';
import { InspectionRecord, SafetyInspectionsService } from '@/services/safety-incidents.service';
import {
  FileCheck,
  Shield,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  Calendar,
  Download,
  ChevronRight,
  ArrowUpRight,
  Filter,
  Search,
  Building2,
  ClipboardCheck,
  AlertCircle,
  RefreshCcw,
  ExternalLink,
  Info,
} from 'lucide-react';
import {
  RadialBarChart,
  RadialBar,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from 'recharts';
import {
  HrSafetyService,
  SafetyReport,
  RegulatoryFramework,
  ComplianceCategory,
  ComplianceDeadline,
  AuditHistoryRow,
  rowsToCsv,
  downloadTextFile,
} from '@/services/hr-safety.service';

interface NonComplianceRow {
  id: string;
  requirement: string;
  framework: string;
  severity: string;
  identified: string;
  status: string;
  owner: string;
}

export default function ComplianceReportsPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedFramework, setSelectedFramework] = useState('all');
  const [nonComplianceItems, setNonComplianceItems] = useState<NonComplianceRow[]>([]);
  const [regulatoryFrameworks, setRegulatoryFrameworks] = useState<RegulatoryFramework[]>([]);
  const [complianceByCategory, setComplianceByCategory] = useState<ComplianceCategory[]>([]);
  const [upcomingDeadlines, setUpcomingDeadlines] = useState<ComplianceDeadline[]>([]);
  const [auditHistory, setAuditHistory] = useState<AuditHistoryRow[]>([]);
  const [nextInspection, setNextInspection] = useState<InspectionRecord | null>(null);
  const [syncedAt, setSyncedAt] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // derived: totals from the reference frameworks, open items from fetched list
  const totalRequirements = regulatoryFrameworks.reduce((s, f) => s + (Number(f.total) || 0), 0);
  const compliantRequirements = regulatoryFrameworks.reduce((s, f) => s + (Number(f.compliant) || 0), 0);
  const complianceStats = {
    overallScore: totalRequirements
      ? Math.round((compliantRequirements / totalRequirements) * 1000) / 10
      : 0,
    totalRequirements,
    compliant: compliantRequirements,
    nonCompliant: nonComplianceItems.length, // derived from fetched non-compliance list
    pending: nonComplianceItems.filter((i) => i.status === 'In Progress').length,
    upcomingDeadlines: upcomingDeadlines.length,
  };

  // derived from complianceStats.overallScore
  const complianceGaugeData = [
    { name: 'Score', value: complianceStats.overallScore, fill: '#22c55e' },
  ];

  const load = useCallback(async (isCancelled: () => boolean = () => false) => {
      const cancelled = isCancelled();
      setIsLoading(true);
      setLoadError(null);
      try {
        const [rows, breakdown, scheduled] = await Promise.all([
          HrSafetyService.getReports('compliance'),
          HrSafetyService.getReportBreakdowns('compliance'),
          SafetyInspectionsService.list('inspection,schedule', 'scheduled').catch(() => [] as InspectionRecord[]),
        ]);
        const mapped: NonComplianceRow[] = rows.map((row: SafetyReport) => {
          const meta = (row.meta || {}) as any;
          return {
            id: String(row.id),
            requirement: row.label ?? '',
            framework: row.framework ?? '',
            severity: row.severity ?? '',
            identified: row.period ?? meta.identified ?? '',
            status: row.status ?? '',
            owner: meta.owner ?? '',
          };
        });
        if (!cancelled && !isCancelled()) {
          setNonComplianceItems(mapped);
          setRegulatoryFrameworks(breakdown.regulatoryFrameworks);
          setComplianceByCategory(breakdown.complianceByCategory);
          setUpcomingDeadlines(breakdown.upcomingDeadlines);
          setAuditHistory(breakdown.auditHistory);
          const upcoming = [...scheduled].sort((a, b) => (a.scheduledDate ?? '').localeCompare(b.scheduledDate ?? ''));
          setNextInspection(upcoming[0] ?? null);
          setSyncedAt(new Date().toLocaleTimeString());
        }
      } catch (err) {
        if (!isCancelled()) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load compliance items');
          setNonComplianceItems([]);
        }
      } finally {
        if (!isCancelled()) setIsLoading(false);
      }
  }, []);

  useEffect(() => {
    let cancelled = false;
    load(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [load]);

  /** Audit-readiness checklist: every open non-compliance and every upcoming deadline. */
  const handlePrepareChecklist = () =>
    exportToCsv('audit-readiness-checklist', [
      ...nonComplianceItems
        .filter((i) => (i.status || '').toLowerCase() !== 'closed')
        .map((i) => ({ item: i.requirement, framework: i.framework, owner: i.owner, due: '', source: 'Open non-compliance', done: '' })),
      ...upcomingDeadlines.map((d) => ({ item: d.requirement, framework: d.framework, owner: '', due: d.dueDate, source: `Deadline (${d.priority})`, done: '' })),
    ]);

  const handleExport = () => {
    const csv = rowsToCsv(
      nonComplianceItems.map((i) => ({
        id: i.id,
        requirement: i.requirement,
        framework: i.framework,
        severity: i.severity,
        identified: i.identified,
        status: i.status,
        owner: i.owner,
      })),
    );
    downloadTextFile(
      `compliance-report-${new Date().toISOString().slice(0, 10)}.csv`,
      csv,
    );
  };

  return (
    <div className="p-3 space-y-2 text-sm font-medium">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
            <FileCheck className="h-5 w-5 text-orange-600" />
            Compliance Reports & Regulatory Tracking
          </h1>
          <p className="text-gray-500 mt-1 text-xs font-semibold leading-none">
            Monitor regulatory compliance status and audit readiness
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            onClick={() => load()}
            disabled={isLoading}
            title={syncedAt ? `Last synced ${syncedAt}` : undefined}
          >
            <RefreshCcw /> Sync Status
          </Button>
          <Button
            onClick={handleExport}
            disabled={nonComplianceItems.length === 0}
          >
            <Download /> Export Report
          </Button>
        </div>
      </div>

      {isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading compliance items…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      {/* Compliance Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
        {/* Compliance Score Gauge */}
        <div className="md:col-span-2 bg-white p-3 rounded-lg border border-gray-100">
          <div className="flex items-center justify-between mb-2">
            <div>
              <p className="text-xs font-semibold text-gray-400">Overall Compliance Score</p>
              <p className="text-xl font-semibold text-green-600 mt-2 italic leading-none">{complianceStats.overallScore}%</p>
            </div>
            <div className="w-24 h-24">
              <ResponsiveContainer width="100%" height="100%">
                <RadialBarChart cx="50%" cy="50%" innerRadius="70%" outerRadius="100%" data={complianceGaugeData} startAngle={90} endAngle={-270}>
                  <RadialBar dataKey="value" fill="#22c55e" />
                </RadialBarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-green-500" />
            <span className="text-xs text-gray-600 font-semibold">All critical requirements met</span>
          </div>
        </div>

        <div className="bg-white p-3 rounded-lg border border-gray-100">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs font-semibold text-gray-400">Compliant</p>
              <p className="text-xl font-semibold text-green-600 mt-1 italic leading-none">{complianceStats.compliant}</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <p className="text-xs text-gray-400 mt-3 font-semibold">of {complianceStats.totalRequirements} requirements</p>
        </div>

        <div className="bg-white p-3 rounded-lg border border-red-100">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs font-semibold text-red-400">Non-Compliant</p>
              <p className="text-xl font-semibold text-red-600 mt-1 italic leading-none">{complianceStats.nonCompliant}</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <XCircle className="h-4 w-4" />
            </div>
          </div>
          <p className="text-xs text-red-600 mt-3 font-semibold">Action Required</p>
        </div>

        <div className="bg-gray-900 p-3 rounded-lg text-white relative overflow-hidden">
          <div className="relative z-10 flex justify-between items-start">
            <div>
              <p className="text-xs font-semibold text-gray-500">Upcoming Deadlines</p>
              <p className="text-xl font-semibold text-white mt-1 italic leading-none">{complianceStats.upcomingDeadlines}</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <Calendar className="h-4 w-4" />
            </div>
          </div>
          <p className="text-xs text-orange-500 mt-3 font-semibold">Next 60 days</p>
          <FileCheck className="absolute -bottom-4 -right-4 w-5 h-5 text-white opacity-5" />
        </div>
      </div>

      {/* Regulatory Frameworks & Category Compliance */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-2">
        {/* Regulatory Frameworks */}
        <div className="lg:col-span-2 bg-white rounded-lg border border-gray-100 overflow-hidden">
          <div className="p-3 border-b border-gray-50 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-gray-900 italic flex items-center gap-2 capitalize">
               Regulatory Framework Status
            </h3>
            <Link href="/hr/safety/audits/findings" className="text-xs font-semibold text-orange-600 hover:text-orange-700 transition-colors flex items-center gap-1 capitalize">
              View Details <ChevronRight className="w-3 h-3" />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <DataGrid>
              <thead className="font-semibold text-gray-400">
                <tr>
                  <th>Framework</th>
                  <th className="text-center">Requirements</th>
                  <th className="text-center">Compliant</th>
                  <th className="text-center">Score</th>
                  <th className="text-right">Status</th>
                </tr>
              </thead>
              <tbody>
                {regulatoryFrameworks.map((framework) => (
                  <tr key={framework.name} className="group cursor-pointer">
                    <td>
                      <div className="flex items-center gap-3">
                        <span className="font-semibold text-gray-900 group-hover:text-orange-600 transition-colors">{framework.name}</span>
                      </div>
                    </td>
                    <td className="text-center text-gray-600 font-semibold">{framework.total}</td>
                    <td className="text-center text-green-600 font-semibold">{framework.compliant}</td>
                    <td className="text-center">
                      <div className="flex items-center justify-center gap-2">
                        <div className="w-16 bg-gray-100 h-1.5 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${framework.score >= 95 ? 'bg-green-500' : framework.score >= 90 ? 'bg-yellow-500' : 'bg-red-500'}`}
                            style={{ width: `${framework.score}%` }}
                          ></div>
                        </div>
                        <span className="text-xs font-semibold text-gray-600">{framework.score}%</span>
                      </div>
                    </td>
                    <td className="text-right">
                      <span className={`inline-block px-2 py-0.5 rounded text-xs font-semibold uppercase ${framework.status === 'Compliant' ? 'bg-green-50 text-green-600' :
                          framework.status === 'Minor Issues' ? 'bg-yellow-50 text-yellow-600' : 'bg-red-50 text-red-600'
                        }`}>
                        {framework.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>
        </div>

        {/* Compliance by Category */}
        <div className="bg-white rounded-lg border border-gray-100 p-3">
          <h3 className="text-sm font-semibold text-gray-900 italic flex items-center gap-2 mb-2 capitalize">
            <ClipboardCheck className="w-4 h-4 text-orange-600" /> By Safety Category
          </h3>
          <div className="space-y-2">
            {complianceByCategory.map((cat, i) => (
              <div key={i}>
                <div className="flex justify-between items-center mb-1">
                  <span className="text-xs text-gray-600 font-semibold">{cat.category}</span>
                  <span className={`text-xs font-semibold ${cat.compliant >= 95 ? 'text-green-600' : cat.compliant >= 90 ? 'text-yellow-600' : 'text-red-600'}`}>
                    {cat.compliant}%
                  </span>
                </div>
                <div className="w-full bg-gray-100 h-2 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${cat.compliant >= 95 ? 'bg-green-500' : cat.compliant >= 90 ? 'bg-yellow-500' : 'bg-red-500'}`}
                    style={{ width: `${cat.compliant}%` }}
                  ></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Upcoming Deadlines & Non-Compliance Issues */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
        {/* Upcoming Deadlines */}
        <div className="bg-white rounded-lg border border-gray-100 overflow-hidden">
          <div className="p-3 border-b border-gray-50 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-gray-900 italic flex items-center gap-2 capitalize">
               Upcoming Compliance Deadlines
            </h3>
          </div>
          <div className="divide-y divide-gray-50">
            {upcomingDeadlines.map((deadline) => (
              <div key={deadline.id} className="p-3 hover:bg-gray-50 transition-colors cursor-pointer group">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs text-gray-400 font-semibold">{deadline.id}</span>
                      <span className="text-xs px-1.5 py-0.5 bg-blue-50 text-blue-600 rounded font-semibold">{deadline.framework}</span>
                    </div>
                    <p className="text-xs font-semibold text-gray-900 group-hover:text-orange-600 transition-colors">{deadline.requirement}</p>
                    <p className="text-xs text-gray-500 mt-1">Due: {deadline.dueDate}</p>
                  </div>
                  <div className="text-right">
                    <span className={`inline-block px-2 py-0.5 rounded text-xs font-semibold uppercase ${deadline.priority === 'High' ? 'bg-red-50 text-red-600' :
                        deadline.priority === 'Medium' ? 'bg-yellow-50 text-yellow-600' : 'bg-gray-50 text-gray-600'
                      }`}>
                      {deadline.priority}
                    </span>
                    <p className={`text-xs font-semibold mt-2 ${deadline.daysLeft <= 30 ? 'text-red-600' : 'text-gray-500'}`}>
                      {deadline.daysLeft} days left
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Non-Compliance Items */}
        <div className="bg-white rounded-lg border border-red-100 overflow-hidden">
          <div className="p-3 border-b border-red-50 bg-red-50 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-red-800 italic flex items-center gap-2 capitalize">
              <AlertTriangle className="w-4 h-4" /> Active Non-Compliance Items
            </h3>
            <span className="text-xs font-semibold text-red-600 bg-red-100 px-1.5 py-0.5 rounded">{nonComplianceItems.length} Open</span>
          </div>
          <div className="divide-y divide-gray-50">
            {nonComplianceItems.map((item) => (
              <div key={item.id} className="p-3 hover:bg-gray-50 transition-colors cursor-pointer group">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs text-gray-400 font-semibold">{item.id}</span>
                      <span className={`text-xs px-1.5 py-0.5 rounded font-semibold ${item.severity === 'High' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'
                        }`}>
                        {item.severity}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-gray-900 group-hover:text-orange-600 transition-colors">{item.requirement}</p>
                    <div className="flex items-center gap-3 mt-2">
                      <span className="text-xs text-gray-500">Framework: {item.framework}</span>
                      <span className="text-xs text-gray-500">Owner: {item.owner}</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className={`inline-block px-2 py-0.5 rounded text-xs font-semibold uppercase ${item.status === 'Open' ? 'bg-red-50 text-red-600' :
                        item.status === 'In Progress' ? 'bg-blue-50 text-blue-600' : 'bg-yellow-50 text-yellow-600'
                      }`}>
                      {item.status}
                    </span>
                    <p className="text-xs text-gray-400 mt-2">Since: {item.identified}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Audit History */}
      <div className="bg-white rounded-lg border border-gray-100 overflow-hidden">
        <div className="p-3 border-b border-gray-50 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900 italic flex items-center gap-2 capitalize">
             Recent Audit History
          </h3>
          <Link href="/hr/safety/audits/inspections" className="text-xs font-semibold text-orange-600 hover:text-orange-700 transition-colors flex items-center gap-1 capitalize">
            View All Audits <ChevronRight className="w-3 h-3" />
          </Link>
        </div>
        <div className="overflow-x-auto">
          <DataGrid>
            <thead className="font-semibold text-gray-400">
              <tr>
                <th>Date</th>
                <th>Audit Type</th>
                <th>Scope</th>
                <th className="text-center">Score</th>
                <th className="text-center">Findings</th>
                <th className="text-right">Status</th>
              </tr>
            </thead>
            <tbody>
              {auditHistory.map((audit, i) => (
                <tr key={i} className="group cursor-pointer">
                  <td className="text-gray-600 font-semibold">{audit.date}</td>
                  <td>
                    <span className="font-semibold text-gray-900 group-hover:text-orange-600 transition-colors">{audit.type}</span>
                  </td>
                  <td className="text-gray-600">{audit.scope}</td>
                  <td className="text-center">
                    <span className={`font-semibold ${audit.score >= 95 ? 'text-green-600' : audit.score >= 90 ? 'text-yellow-600' : 'text-red-600'}`}>
                      {audit.score}%
                    </span>
                  </td>
                  <td className="text-center">
                    <span className="text-xs font-semibold text-gray-600">{audit.findings}</span>
                  </td>
                  <td className="text-right">
                    <span className="inline-block px-2 py-0.5 rounded text-xs font-semibold bg-green-50 text-green-600 capitalize">
                      {audit.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {/* Compliance Notice */}
      <div className="bg-blue-50 p-3 rounded-lg border border-blue-100 flex items-start gap-2">
        <div className="flex-shrink-0 text-gray-400">
          <Info className="h-4 w-4" />
        </div>
        <div>
          <p className="text-xs font-semibold text-blue-900">
            {nextInspection
              ? `Next scheduled inspection: ${nextInspection.scheduledDate} · ${nextInspection.title}`
              : 'No inspection is scheduled'}
          </p>
          <p className="text-xs text-blue-700 mt-1">
            {nextInspection
              ? `${nextInspection.auditType ?? 'Inspection'} of ${nextInspection.area ?? 'the site'} by ${nextInspection.auditor ?? 'the auditor'}. Close open non-compliances and corrective actions before it.`
              : 'Schedule inspections under Safety > Audits.'}
          </p>
        </div>
        <Button
          size="sm"
          onClick={handlePrepareChecklist}
          className="ml-auto whitespace-nowrap"
        >
          Prepare Checklist <ExternalLink />
        </Button>
      </div>
    </div>
  );
}
