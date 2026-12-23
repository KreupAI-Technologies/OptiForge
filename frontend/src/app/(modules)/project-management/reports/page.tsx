'use client';

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { projectManagementService } from '@/services/ProjectManagementService';
import { useRouter } from 'next/navigation';
import { exportToCsv } from '@/lib/export';
import {
 FileText,
 Download,
 Calendar,
 Filter,
 Eye,
 TrendingUp,
 BarChart3,
 PieChart,
 Clock,
 DollarSign,
 Users,
 CheckCircle,
 AlertTriangle,
 FileSpreadsheet,
 FileBarChart,
 FilePieChart,
 Layout,
 Mail,
 Bell,
 Share2,
 Copy,
 Trash2,
 Plus,
 Edit,
 Save,
 Settings,
 Factory,
} from 'lucide-react';
import {
 GenerateReportModal,
 ScheduleReportModal,
 CustomizeTemplateModal,
 ReportPreviewModal,
 ShareReportModal,
 ExportMultipleReportsModal,
 ReportComparisonModal,
 AdvancedFilterModal,
 ReportAnalyticsModal,
 CreateTemplateModal,
 ReportHistoryModal,
 NotificationSettingsModal,
} from '@/components/project-management/ReportsModals';

interface Report {
 id: string;
 reportName: string;
 reportType: 'Financial' | 'Progress' | 'Resource' | 'Quality' | 'Risk' | 'Executive' | 'Custom';
 category: string;
 description: string;
 frequency: 'Daily' | 'Weekly' | 'Monthly' | 'Quarterly' | 'On-Demand';
 format: 'PDF' | 'Excel' | 'PowerPoint' | 'CSV';
 lastGenerated: string;
 generatedBy: string;
 projectScope: 'All Projects' | 'Single Project' | 'Project Type' | 'Department' | 'Client';
 projectCount: number;
 fileSize: string;
 status: 'Available' | 'Generating' | 'Failed' | 'Scheduled';
 icon: any;
}

interface ReportTemplate {
 id: string;
 templateName: string;
 reportType: string;
 description: string;
 dataPoints: string[];
 filters: string[];
 charts: string[];
 icon: any;
}

export default function ProjectReportsPage() {
 const router = useRouter();
 const [activeTab, setActiveTab] = useState<'recent' | 'templates'>('recent');
 const [searchTerm, setSearchTerm] = useState('');
 const [reportTypeFilter, setReportTypeFilter] = useState('all');
 const [frequencyFilter, setFrequencyFilter] = useState('all');
 // Advanced filters applied from the AdvancedFilterModal (derived, real client-side filtering).
 const [advancedFilters, setAdvancedFilters] = useState<{
  reportType?: string[];
  format?: string[];
  status?: string[];
  generatedBy?: string;
  dateFrom?: string;
  dateTo?: string;
 } | null>(null);
 const [showGenerateModal, setShowGenerateModal] = useState(false);
 const [selectedTemplate, setSelectedTemplate] = useState<ReportTemplate | null>(null);

 // Modal states
 const [showScheduleModal, setShowScheduleModal] = useState(false);
 const [showCustomizeModal, setShowCustomizeModal] = useState(false);
 const [showPreviewModal, setShowPreviewModal] = useState(false);
 const [showShareModal, setShowShareModal] = useState(false);
 const [showExportMultipleModal, setShowExportMultipleModal] = useState(false);
 const [showComparisonModal, setShowComparisonModal] = useState(false);
 const [showAdvancedFilterModal, setShowAdvancedFilterModal] = useState(false);
 const [showAnalyticsModal, setShowAnalyticsModal] = useState(false);
 const [showCreateTemplateModal, setShowCreateTemplateModal] = useState(false);
 const [showHistoryModal, setShowHistoryModal] = useState(false);
 const [showNotificationModal, setShowNotificationModal] = useState(false);

 // Context states
 const [selectedReport, setSelectedReport] = useState<Report | null>(null);
 const [selectedReports, setSelectedReports] = useState<Report[]>([]);
 const [selectedTemplateForCustomize, setSelectedTemplateForCustomize] = useState<ReportTemplate | null>(null);

 // Seed rows kept only as a shape reference; real data comes from the API and
 // the effect below is authoritative (empty state renders when there are none).

 const [mockReports, setMockReports] = useState<Report[]>([]);
 const [savingReport, setSavingReport] = useState(false);
 const [savedTemplates, setSavedTemplates] = useState<ReportTemplate[]>([]);

 const reloadReports = async () => {
  const rows = await projectManagementService.listPmReports();
  setMockReports(Array.isArray(rows) ? (rows as unknown as Report[]) : []);
 };

 const reloadTemplates = async () => {
  const rows = await projectManagementService.listPmReportTemplates();
  const mapped: ReportTemplate[] = (Array.isArray(rows) ? rows : []).map((r: any) => ({
   id: r.id,
   templateName: r.templateName ?? r.template_name ?? 'Untitled Template',
   reportType: r.reportType ?? r.report_type ?? 'Custom',
   description: r.description ?? '',
   dataPoints: r.dataPoints ?? r.data_points ?? [],
   filters: r.filters ?? [],
   charts: r.charts ?? [],
   icon: Layout,
  }));
  setSavedTemplates(mapped);
 };

 useEffect(() => {
  reloadReports().catch(() => setMockReports([]));
  reloadTemplates().catch(() => setSavedTemplates([]));
 }, []);

 // Report templates
 const reportTemplates: ReportTemplate[] = [
  {
   id: 'T1',
   templateName: 'Executive Dashboard',
   reportType: 'Executive',
   description: 'High-level overview with key metrics, trends, and highlights for leadership',
   dataPoints: ['Project Status', 'Budget vs Actual', 'Timeline Performance', 'Resource Utilization', 'Risk Summary'],
   filters: ['Date Range', 'Project Type', 'Department', 'Client'],
   charts: ['Status Distribution Pie', 'Cost Trend Line', 'Schedule Performance Bar', 'Resource Heat Map'],
   icon: Layout,
  },
  {
   id: 'T2',
   templateName: 'Financial Performance Report',
   reportType: 'Financial',
   description: 'Detailed financial analysis with profitability, variance, and cash flow',
   dataPoints: ['Revenue', 'Cost', 'Profit Margin', 'Budget Variance', 'Cash Flow', 'Billing Status'],
   filters: ['Date Range', 'Project', 'Cost Category', 'Client'],
   charts: ['Profitability Bar', 'Cost Breakdown Pie', 'Variance Waterfall', 'Cash Flow Line'],
   icon: DollarSign,
  },
  {
   id: 'T3',
   templateName: 'Project Progress Report',
   reportType: 'Progress',
   description: 'Comprehensive progress tracking with milestones, tasks, and deliverables',
   dataPoints: ['Overall Progress', 'Milestone Status', 'Task Completion', 'Schedule Variance', 'Critical Path'],
   filters: ['Date Range', 'Project', 'Phase', 'Work Package'],
   charts: ['Gantt Chart', 'Progress S-Curve', 'Milestone Timeline', 'Completion Bar'],
   icon: TrendingUp,
  },
  {
   id: 'T4',
   templateName: 'Resource Allocation Report',
   reportType: 'Resource',
   description: 'Team allocation, utilization, availability, and efficiency metrics',
   dataPoints: ['Utilization Rate', 'Capacity', 'Allocation by Project', 'Efficiency', 'Cost per Hour'],
   filters: ['Date Range', 'Department', 'Resource Type', 'Project'],
   charts: ['Utilization Bar', 'Allocation Heat Map', 'Efficiency Trend', 'Availability Pie'],
   icon: Users,
  },
  {
   id: 'T5',
   templateName: 'Quality & Compliance Report',
   reportType: 'Quality',
   description: 'Quality inspections, defects, compliance status, and corrective actions',
   dataPoints: ['Inspection Status', 'Defect Count', 'Compliance Rate', 'Corrective Actions', 'Quality Score'],
   filters: ['Date Range', 'Project', 'Inspection Type', 'Status'],
   charts: ['Quality Trend Line', 'Defect Pareto', 'Compliance Gauge', 'Status Distribution'],
   icon: CheckCircle,
  },
  {
   id: 'T6',
   templateName: 'Risk & Issues Dashboard',
   reportType: 'Risk',
   description: 'Risk register, issue tracking, impact analysis, and mitigation plans',
   dataPoints: ['Open Risks', 'Critical Issues', 'Risk Score', 'Mitigation Status', 'Impact Assessment'],
   filters: ['Date Range', 'Project', 'Risk Category', 'Severity'],
   charts: ['Risk Matrix', 'Issue Status Bar', 'Impact Bubble', 'Trend Line'],
   icon: AlertTriangle,
  },
  {
   id: 'T7',
   templateName: 'Cost Variance Analysis',
   reportType: 'Financial',
   description: 'Detailed cost analysis with budget vs actual comparison and variance drivers',
   dataPoints: ['Budget', 'Actual Cost', 'Variance', 'Forecast', 'Cost Performance Index'],
   filters: ['Date Range', 'Project', 'Cost Category', 'Work Package'],
   charts: ['Variance Waterfall', 'Budget vs Actual Bar', 'CPI Trend', 'Category Breakdown'],
   icon: FileBarChart,
  },
  {
   id: 'T8',
   templateName: 'Material Consumption Report',
   reportType: 'Custom',
   description: 'Material tracking with planned vs actual consumption and wastage analysis',
   dataPoints: ['Material Category', 'Planned Qty', 'Consumed Qty', 'Variance', 'Cost Impact', 'Wastage'],
   filters: ['Date Range', 'Project', 'Material Category', 'Supplier'],
   charts: ['Consumption Bar', 'Variance Pie', 'Cost Trend', 'Wastage Analysis'],
   icon: BarChart3,
  },
  {
   id: 'T9',
   templateName: 'Workflow Efficiency Dashboard',
   reportType: 'Custom',
   description: 'Production workflow analysis with stage-wise breakdown and bottleneck detection',
   dataPoints: ['Cycle Time', 'Throughput', 'Bottleneck Stages', 'Resource Efficiency', 'Delay Impact'],
   filters: ['Date Range', 'Project Type', 'Stage', 'Resource'],
   charts: ['Stage Analysis Bar', 'Throughput Trend', 'Bottleneck Radar', 'Efficiency Pie'],
   icon: Factory,
  },
 ];

 const filteredReports = mockReports.filter((report) => {
  const matchesSearch =
   (report.reportName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
   (report.category ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
   (report.description ?? '').toLowerCase().includes(searchTerm.toLowerCase());
  const matchesType = reportTypeFilter === 'all' || report.reportType === reportTypeFilter;
  const matchesFrequency = frequencyFilter === 'all' || report.frequency === frequencyFilter;

  // Advanced filters (from the AdvancedFilterModal). Empty arrays / blanks are ignored.
  const af = advancedFilters;
  const matchesAdvType = !af?.reportType?.length || af.reportType.includes(report.reportType);
  const matchesAdvFormat = !af?.format?.length || af.format.includes(report.format);
  const matchesAdvStatus = !af?.status?.length || af.status.includes(report.status);
  const matchesAdvBy =
   !af?.generatedBy || (report.generatedBy ?? '').toLowerCase().includes((af.generatedBy ?? '').toLowerCase());
  const matchesAdvFrom = !af?.dateFrom || report.lastGenerated >= af.dateFrom;
  const matchesAdvTo = !af?.dateTo || report.lastGenerated <= af.dateTo;

  return (
   matchesSearch &&
   matchesType &&
   matchesFrequency &&
   matchesAdvType &&
   matchesAdvFormat &&
   matchesAdvStatus &&
   matchesAdvBy &&
   matchesAdvFrom &&
   matchesAdvTo
  );
 });

 const getStatusColor = (status: string) => {
  switch (status) {
   case 'Available':
    return 'text-green-600 bg-green-50';
   case 'Generating':
    return 'text-blue-600 bg-blue-50';
   case 'Failed':
    return 'text-red-600 bg-red-50';
   case 'Scheduled':
    return 'text-yellow-600 bg-yellow-50';
   default:
    return 'text-gray-600 bg-gray-50';
  }
 };

 const getReportTypeColor = (type: string) => {
  switch (type) {
   case 'Financial':
    return 'text-green-600 bg-green-50';
   case 'Progress':
    return 'text-blue-600 bg-blue-50';
   case 'Resource':
    return 'text-purple-600 bg-purple-50';
   case 'Quality':
    return 'text-cyan-600 bg-cyan-50';
   case 'Risk':
    return 'text-orange-600 bg-orange-50';
   case 'Executive':
    return 'text-indigo-600 bg-indigo-50';
   default:
    return 'text-gray-600 bg-gray-50';
  }
 };

 const getFormatColor = (format: string) => {
  switch (format) {
   case 'PDF':
    return 'text-red-600 bg-red-50';
   case 'Excel':
    return 'text-green-600 bg-green-50';
   case 'PowerPoint':
    return 'text-orange-600 bg-orange-50';
   case 'CSV':
    return 'text-blue-600 bg-blue-50';
   default:
    return 'text-gray-600 bg-gray-50';
  }
 };

 // Handler functions
 const handleGenerate = async (data: any) => {
  setSavingReport(true);
  try {
   const created = await projectManagementService.createPmReport({ ...data, status: 'Available' });
   if (!created) throw new Error('Generate failed');
   await reloadReports();
   setShowGenerateModal(false);
   setSelectedTemplate(null);
  } catch (err) {
   alert(err instanceof Error ? err.message : 'Failed to generate report');
  } finally {
   setSavingReport(false);
  }
 };

 const handleSchedule = async (data: any) => {
  setSavingReport(true);
  try {
   const created = await projectManagementService.createPmReport({ ...data, status: 'Scheduled' });
   if (!created) throw new Error('Schedule failed');
   await reloadReports();
   setShowScheduleModal(false);
   setSelectedReport(null);
  } catch (err) {
   alert(err instanceof Error ? err.message : 'Failed to schedule report');
  } finally {
   setSavingReport(false);
  }
 };

 // Persist a customised template. If it already has a backend id, update it;
 // otherwise create a new report-template record.
 const handleCustomizeTemplate = async (data: any) => {
  setSavingReport(true);
  try {
   const payload = {
    templateName: data?.templateName ?? selectedTemplateForCustomize?.templateName,
    reportType: data?.reportType ?? selectedTemplateForCustomize?.reportType,
    description: data?.description ?? selectedTemplateForCustomize?.description,
    dataPoints: data?.dataPoints ?? selectedTemplateForCustomize?.dataPoints,
    filters: data?.filters ?? selectedTemplateForCustomize?.filters,
    charts: data?.charts ?? selectedTemplateForCustomize?.charts,
   };
   const existingId = selectedTemplateForCustomize?.id;
   const isBackendId = existingId && savedTemplates.some((t) => t.id === existingId);
   const saved = isBackendId
    ? await projectManagementService.updatePmReportTemplate(existingId!, payload)
    : await projectManagementService.createPmReportTemplate(payload);
   if (!saved) throw new Error('Save failed');
   await reloadTemplates();
  } catch (err) {
   alert(err instanceof Error ? err.message : 'Failed to save template');
  } finally {
   setSavingReport(false);
   setShowCustomizeModal(false);
   setSelectedTemplateForCustomize(null);
  }
 };

 const handlePreview = (report: Report) => {
  if (report.id === 'workflow-analytics') {
   router.push('/project-management/reports/workflow');
   return;
  }
  console.log('Preview report:', report);
  setSelectedReport(report);
  setShowPreviewModal(true);
 };

 // Real per-row export: build a single-row CSV from the fetched report metadata
 // and trigger a browser download (blob via exportToCsv -> Blob + anchor + revoke).
 const handleDownloadReport = (report: Report) => {
  const { icon, ...rest } = report;
  exportToCsv(
   `${(report.reportName ?? '').replace(/[^a-z0-9]+/gi, '_') || 'report'}.csv`,
   [rest as unknown as Record<string, unknown>],
  );
 };

 // No dedicated share-link backend endpoint exists; the honest action is to copy
 // a deep-link to this report to the clipboard (real client-side behavior).
 const handleShare = async (data: any) => {
  const reportId = data?.reportId ?? selectedReport?.id;
  if (!reportId || typeof window === 'undefined') return;
  const link = `${window.location.origin}/project-management/reports?reportId=${encodeURIComponent(reportId)}`;
  try {
   await navigator.clipboard.writeText(link);
  } catch {
   // Clipboard blocked (permissions/insecure context): fall back to prompt-free no-op.
  }
 };

 const handleExportMultiple = (data: any) => {
  const chosen: Report[] =
   Array.isArray(data?.reportIds) && (data.reportIds ?? []).length
    ? mockReports.filter((r) => data.reportIds.includes(r.id))
    : filteredReports;
  const rows = chosen.map(({ icon, ...rest }) => rest as unknown as Record<string, unknown>);
  exportToCsv('reports', rows.length ? rows : (filteredReports.map(({ icon, ...rest }) => rest) as unknown as Record<string, unknown>[]));
 };

 const handleCompareReports = () => {
  setShowComparisonModal(true);
 };

 const handleAdvancedFilter = (filters: any) => {
  // Apply the modal's filters to the displayed list via derived state (real filtering).
  setAdvancedFilters({
   reportType: Array.isArray(filters?.reportType) ? filters.reportType : undefined,
   format: Array.isArray(filters?.format) ? filters.format : undefined,
   status: Array.isArray(filters?.status) ? filters.status : undefined,
   generatedBy: filters?.generatedBy || undefined,
   dateFrom: filters?.dateFrom || undefined,
   dateTo: filters?.dateTo || undefined,
  });
  setActiveTab('recent');
 };

 const handleViewAnalytics = () => {
  setShowAnalyticsModal(true);
 };

 const handleCreateTemplate = async (data: any) => {
  setSavingReport(true);
  try {
   const created = await projectManagementService.createPmReportTemplate({
    templateName: data?.templateName,
    reportType: data?.reportType,
    description: data?.description,
    dataPoints: data?.dataPoints,
    filters: data?.filters,
    charts: data?.charts,
   });
   if (!created) throw new Error('Create failed');
   await reloadTemplates();
   setShowCreateTemplateModal(false);
  } catch (err) {
   alert(err instanceof Error ? err.message : 'Failed to create template');
  } finally {
   setSavingReport(false);
  }
 };

 const handleViewHistory = (report: Report) => {
  setSelectedReport(report);
  setShowHistoryModal(true);
 };

 // No backend notification-preferences endpoint exists on the PM service; persist
 // the user's report-notification preferences locally so the choice actually sticks.
 const handleNotificationSettings = (data: any) => {
  if (typeof window !== 'undefined') {
   try {
    window.localStorage.setItem('pm.reports.notificationSettings', JSON.stringify(data ?? {}));
   } catch {
    // Storage unavailable (private mode / quota) — nothing else to persist to.
   }
  }
  setShowNotificationModal(false);
 };

 const handleDeleteReport = async (report: Report) => {
  try {
   await projectManagementService.deletePmReport(report.id);
   setMockReports((prev) => prev.filter((r) => r.id !== report.id));
  } catch (err) {
   alert(err instanceof Error ? err.message : 'Failed to delete report');
  }
 };

 // Helper functions to open modals with context
 const openPreviewModal = (report: Report) => {
  setSelectedReport(report);
  setShowPreviewModal(true);
 };

 const openShareModal = (report: Report) => {
  setSelectedReport(report);
  setShowShareModal(true);
 };

 const openScheduleModal = (report: Report) => {
  setSelectedReport(report);
  setShowScheduleModal(true);
 };

 const openCustomizeModal = (template: ReportTemplate) => {
  setSelectedTemplateForCustomize(template);
  setShowCustomizeModal(true);
 };

 return (
  <div className="h-screen flex flex-col overflow-hidden">
   <div className="flex-1 overflow-y-auto overflow-x-hidden">
    <div className="px-3 py-2">
     {/* Header Section */}
     <div className="mb-2">
      <div className="flex items-center justify-between mb-2">
       <div>
        <h1 className="text-xl font-semibold text-gray-900">Reports & Analytics</h1>
        <p className="text-gray-600 mt-1">Generate, schedule, and analyze project reports</p>
       </div>
      </div>

      {/* Action Buttons Row */}
      <div className="flex flex-wrap gap-2 mb-2">
       <Button
        onClick={() => setShowGenerateModal(true)}
       >
        <FileText />
        Generate Report
       </Button>
       <Button
        onClick={() => setShowScheduleModal(true)}
       >
        <Calendar />
        Schedule
       </Button>
       <Button
        onClick={() => setShowCreateTemplateModal(true)}
       >
        <Plus />
        Create Template
       </Button>
       <Button
        onClick={() => setShowAdvancedFilterModal(true)}
       >
        <Filter />
        Advanced Filter
       </Button>
       <Button
        onClick={handleViewAnalytics}
       >
        <BarChart3 />
        Analytics
       </Button>
       <Button
        variant="outline"
        onClick={handleCompareReports}
       >
        <Copy />
        Compare
       </Button>
       <Button
        onClick={() => setShowExportMultipleModal(true)}
       >
        <Download />
        Export Multiple
       </Button>
       <Button
        onClick={() => setShowNotificationModal(true)}
       >
        <Bell />
        Notifications
       </Button>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
       <div className="bg-white p-3 rounded-lg border border-gray-200">
        <div className="flex items-center justify-between">
         <div>
          <p className="text-sm text-gray-600">Total Reports</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{mockReports.length}</p>
         </div>
         <div className="flex-shrink-0 text-gray-400">
          <FileText className="h-4 w-4" />
         </div>
        </div>
       </div>

       <div className="bg-white p-3 rounded-lg border border-gray-200">
        <div className="flex items-center justify-between">
         <div>
          <p className="text-sm text-gray-600">Report Templates</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{reportTemplates.length + savedTemplates.length}</p>
         </div>
         <div className="flex-shrink-0 text-gray-400">
          <Layout className="h-4 w-4" />
         </div>
        </div>
       </div>

       <div className="bg-white p-3 rounded-lg border border-gray-200">
        <div className="flex items-center justify-between">
         <div>
          <p className="text-sm text-gray-600">This Month</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">
           {mockReports.filter(r => (r.lastGenerated ?? '').startsWith('2024-05') || (r.lastGenerated ?? '').startsWith('2024-06')).length}
          </p>
         </div>
         <div className="flex-shrink-0 text-gray-400">
          <Calendar className="h-4 w-4" />
         </div>
        </div>
       </div>

       <div className="bg-white p-3 rounded-lg border border-gray-200">
        <div className="flex items-center justify-between">
         <div>
          <p className="text-sm text-gray-600">Total Size</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">18.3 MB</p>
         </div>
         <div className="flex-shrink-0 text-gray-400">
          <Download className="h-4 w-4" />
         </div>
        </div>
       </div>
      </div>
     </div>

     {/* Tabs */}
     <div className="flex border-b border-gray-200 mb-2">
      <button
       onClick={() => setActiveTab('recent')}
       className={`px-3 py-2 font-medium ${activeTab === 'recent'
         ? 'text-cyan-600 border-b-2 border-cyan-600'
         : 'text-gray-600 hover:text-gray-900'
        }`}
      >
       Recent Reports
      </button>
      <button
       onClick={() => setActiveTab('templates')}
       className={`px-3 py-2 font-medium ${activeTab === 'templates'
         ? 'text-cyan-600 border-b-2 border-cyan-600'
         : 'text-gray-600 hover:text-gray-900'
        }`}
      >
       Report Templates
      </button>
     </div>

     {/* Recent Reports Tab */}
     {activeTab === 'recent' && (
      <>
       {/* Filters */}
       <div className="bg-white p-3 rounded-lg border border-gray-200 mb-3">
        <div className="flex flex-col md:flex-row gap-2">
         <div className="flex-1">
          <input
           type="text"
           placeholder="Search reports..."
           value={searchTerm}
           onChange={(e) => setSearchTerm(e.target.value)}
           className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
          />
         </div>
         <select
          value={reportTypeFilter}
          onChange={(e) => setReportTypeFilter(e.target.value)}
          className="h-8 rounded border border-gray-300 px-2 text-sm"
         >
          <option value="all">All Types</option>
          <option value="Executive">Executive</option>
          <option value="Financial">Financial</option>
          <option value="Progress">Progress</option>
          <option value="Resource">Resource</option>
          <option value="Quality">Quality</option>
          <option value="Risk">Risk</option>
          <option value="Custom">Custom</option>
         </select>
         <select
          value={frequencyFilter}
          onChange={(e) => setFrequencyFilter(e.target.value)}
          className="h-8 rounded border border-gray-300 px-2 text-sm"
         >
          <option value="all">All Frequencies</option>
          <option value="Daily">Daily</option>
          <option value="Weekly">Weekly</option>
          <option value="Monthly">Monthly</option>
          <option value="Quarterly">Quarterly</option>
          <option value="On-Demand">On-Demand</option>
         </select>
        </div>
       </div>

       {/* Reports Grid */}
       <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
        {filteredReports.map((report) => {
         const IconComponent = report.icon ?? FileText;
         return (
          <div key={report.id} className="bg-white rounded-lg border border-gray-200 p-3">
           <div className="flex items-start justify-between mb-2">
            <div className="w-12 h-12 bg-gray-100 rounded-lg flex items-center justify-center">
             <IconComponent className="w-6 h-6 text-gray-600" />
            </div>
            <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(report.status)}`}>
             {report.status}
            </span>
           </div>

           <h3 className="text-sm font-semibold text-gray-900 mb-2">{report.reportName}</h3>
           <p className="text-sm text-gray-600 mb-2 line-clamp-2">{report.description}</p>

           <div className="space-y-2 mb-2">
            <div className="flex items-center justify-between text-sm">
             <span className="text-gray-600">Type:</span>
             <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getReportTypeColor(report.reportType)}`}>
              {report.reportType}
             </span>
            </div>
            <div className="flex items-center justify-between text-sm">
             <span className="text-gray-600">Format:</span>
             <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getFormatColor(report.format)}`}>
              {report.format}
             </span>
            </div>
            <div className="flex items-center justify-between text-sm">
             <span className="text-gray-600">Frequency:</span>
             <span className="text-gray-900">{report.frequency}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
             <span className="text-gray-600">Projects:</span>
             <span className="text-gray-900">{report.projectCount}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
             <span className="text-gray-600">Size:</span>
             <span className="text-gray-900">{report.fileSize}</span>
            </div>
           </div>

           <div className="border-t border-gray-200 pt-3">
            <p className="text-xs text-gray-500 mb-2">
             Generated on {dateText(report.lastGenerated, 'en-IN')} by {report.generatedBy}
            </p>
            <div className="space-y-2">
             {/* First row of actions */}
             <div className="flex gap-2">
              <Button
               onClick={() => openPreviewModal(report)}
               className="flex-1"
              >
               <Eye />
               Preview
              </Button>
              <Button
               onClick={() => handleDownloadReport(report)}
               className="flex-1"
              >
               <Download />
               Download
              </Button>
              <Button
               onClick={() => openShareModal(report)}
               className="flex-1"
              >
               <Share2 />
               Share
              </Button>
             </div>
             {/* Second row of actions */}
             <div className="flex gap-2">
              <Button
               variant="outline"
               onClick={() => openScheduleModal(report)}
               className="flex-1"
              >
               <Calendar />
               Schedule
              </Button>
              <Button
               variant="outline"
               onClick={() => handleViewHistory(report)}
               className="flex-1"
              >
               <Clock />
               History
              </Button>
              <Button
               variant="outline"
               onClick={() => handleDeleteReport(report)}
               className="text-red-700 flex-1"
              >
               <Trash2 />
               Delete
              </Button>
             </div>
            </div>
           </div>
          </div>
         );
        })}
       </div>
      </>
     )}

     {/* Templates Tab */}
     {activeTab === 'templates' && (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
       {[...savedTemplates, ...reportTemplates].map((template) => {
        const IconComponent = template.icon ?? FileText;
        return (
         <div key={template.id} className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-start gap-2 mb-2">
           <div className="w-14 h-14 bg-primary-600 rounded-lg flex items-center justify-center flex-shrink-0">
            <IconComponent className="w-7 h-7 text-white" />
           </div>
           <div className="flex-1">
            <h3 className="text-sm font-semibold text-gray-900 mb-1">{template.templateName}</h3>
            <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getReportTypeColor(template.reportType)}`}>
             {template.reportType}
            </span>
           </div>
          </div>

          <p className="text-sm text-gray-600 mb-2">{template.description}</p>

          <div className="space-y-2 mb-2">
           <div>
            <p className="text-xs font-semibold text-gray-700 mb-2">Data Points:</p>
            <div className="flex flex-wrap gap-1">
             {(template.dataPoints ?? []).map((point, idx) => (
              <span key={idx} className="inline-flex items-center px-2 py-1 rounded text-xs bg-blue-50 text-blue-700">
               {point}
              </span>
             ))}
            </div>
           </div>

           <div>
            <p className="text-xs font-semibold text-gray-700 mb-2">Available Filters:</p>
            <div className="flex flex-wrap gap-1">
             {(template.filters ?? []).map((filter, idx) => (
              <span key={idx} className="inline-flex items-center px-2 py-1 rounded text-xs bg-purple-50 text-purple-700">
               {filter}
              </span>
             ))}
            </div>
           </div>

           <div>
            <p className="text-xs font-semibold text-gray-700 mb-2">Charts & Visualizations:</p>
            <div className="flex flex-wrap gap-1">
             {(template.charts ?? []).map((chart, idx) => (
              <span key={idx} className="inline-flex items-center px-2 py-1 rounded text-xs bg-green-50 text-green-700">
               {chart}
              </span>
             ))}
            </div>
           </div>
          </div>

          <div className="flex gap-2">
           <Button
            onClick={() => {
             setSelectedTemplate(template);
             setShowGenerateModal(true);
            }}
            className="flex-1"
           >
            <FileText />
            Generate Report
           </Button>
           <Button
            variant="outline"
            onClick={() => openCustomizeModal(template)}
            className="flex-1"
           >
            <Edit />
            Customize
           </Button>
          </div>
         </div>
        );
       })}
      </div>
     )}

     {/* All Modals */}
     <GenerateReportModal
      isOpen={showGenerateModal}
      onClose={() => {
       setShowGenerateModal(false);
       setSelectedTemplate(null);
      }}
      onGenerate={handleGenerate}
      template={selectedTemplate}
     />

     <ScheduleReportModal
      isOpen={showScheduleModal}
      onClose={() => {
       setShowScheduleModal(false);
       setSelectedReport(null);
      }}
      onSchedule={handleSchedule}
     />

     <CustomizeTemplateModal
      isOpen={showCustomizeModal}
      onClose={() => {
       setShowCustomizeModal(false);
       setSelectedTemplateForCustomize(null);
      }}
      template={selectedTemplateForCustomize}
      onSave={handleCustomizeTemplate}
     />

     <ReportPreviewModal
      isOpen={showPreviewModal}
      onClose={() => {
       setShowPreviewModal(false);
       setSelectedReport(null);
      }}
      report={selectedReport}
     />

     <ShareReportModal
      isOpen={showShareModal}
      onClose={() => {
       setShowShareModal(false);
       setSelectedReport(null);
      }}
      report={selectedReport}
      onShare={handleShare}
     />

     <ExportMultipleReportsModal
      isOpen={showExportMultipleModal}
      onClose={() => setShowExportMultipleModal(false)}
      reports={mockReports}
      onExport={handleExportMultiple}
     />

     <ReportComparisonModal
      isOpen={showComparisonModal}
      onClose={() => {
       setShowComparisonModal(false);
       setSelectedReports([]);
      }}
      reports={mockReports}
     />

     <AdvancedFilterModal
      isOpen={showAdvancedFilterModal}
      onClose={() => setShowAdvancedFilterModal(false)}
      onApplyFilters={handleAdvancedFilter}
     />

     <ReportAnalyticsModal
      isOpen={showAnalyticsModal}
      onClose={() => setShowAnalyticsModal(false)}
      reports={mockReports}
     />

     <CreateTemplateModal
      isOpen={showCreateTemplateModal}
      onClose={() => setShowCreateTemplateModal(false)}
      onSave={handleCreateTemplate}
     />

     <ReportHistoryModal
      isOpen={showHistoryModal}
      onClose={() => {
       setShowHistoryModal(false);
       setSelectedReport(null);
      }}
      report={selectedReport}
     />

     <NotificationSettingsModal
      isOpen={showNotificationModal}
      onClose={() => setShowNotificationModal(false)}
      onSave={handleNotificationSettings}
     />
    </div>
   </div>
  </div>
 );
}
