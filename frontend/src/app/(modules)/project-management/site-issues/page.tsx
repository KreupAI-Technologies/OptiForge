'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { projectManagementService } from '@/services/ProjectManagementService';
import { AttachmentsService } from '@/services/attachments.service';

/** Site issue files are attachments of the issue under this entity type. */
const SITE_ISSUE_ATTACHMENT_ENTITY = 'site_issue';
import { AlertTriangle, CheckCircle, Clock, XCircle, TrendingUp, Users, Eye, Plus, Edit, FileText, Upload, MessageSquare, Shield } from 'lucide-react';
import {
 ReportIssueModal,
 EditIssueModal,
 AssignIssueModal,
 UpdateStatusModal,
 AddRootCauseModal,
 AddSolutionModal,
 AddResolutionModal,
 AddPreventiveMeasuresModal,
 UploadAttachmentsModal,
 AddCommentsModal,
 GenerateReportModal,
 type IssueReportOptions,
 ViewFullDetailsModal,
} from '@/components/project-management/SiteIssuesModals';
import { currentActorName } from '@/lib/current-actor';
import { localDay } from '@/lib/local-day';
import { exportReport } from '@/lib/report-export';
import { compactMoney } from '@/lib/currency';
import { ListSelect } from '@/components/ui/ListSelect';

interface SiteIssue {
 id: string;
 issueNumber: string;
 projectId: string;
 projectName: string;
 issueTitle: string;
 issueType: 'Safety' | 'Quality' | 'Technical' | 'Material' | 'Resource' | 'Schedule' | 'Client' | 'Other';
 severity: 'Critical' | 'High' | 'Medium' | 'Low';
 priority: 'P1' | 'P2' | 'P3' | 'P4';
 reportedDate: string;
 reportedBy: string;
 reportedByRole: string;
 location: string;
 description: string;
 impactOnWork: string;
 rootCause: string;
 proposedSolution: string;
 assignedTo: string;
 targetDate: string;
 actualResolutionDate: string | null;
 status: 'Open' | 'In Progress' | 'Resolved' | 'Closed' | 'Reopened';
 resolutionDetails: string;
 costImpact: number;
 scheduleImpact: number;
 preventiveMeasures: string;
 attachments: number;
 relatedIssues: string[];
 comments?: string[];
}

export default function SiteIssuesPage() {
 const [searchQuery, setSearchQuery] = useState('');
 const [filterStatus, setFilterStatus] = useState<string>('all');
 const [filterSeverity, setFilterSeverity] = useState<string>('all');
 const [filterType, setFilterType] = useState<string>('all');
 const [showAddModal, setShowAddModal] = useState(false);
 const [selectedIssue, setSelectedIssue] = useState<SiteIssue | null>(null);

 // Modal states
 const [showReportModal, setShowReportModal] = useState(false);
 const [showEditModal, setShowEditModal] = useState(false);
 const [showAssignModal, setShowAssignModal] = useState(false);
 const [showStatusModal, setShowStatusModal] = useState(false);
 const [showRootCauseModal, setShowRootCauseModal] = useState(false);
 const [showSolutionModal, setShowSolutionModal] = useState(false);
 const [showResolutionModal, setShowResolutionModal] = useState(false);
 const [showPreventiveModal, setShowPreventiveModal] = useState(false);
 const [showAttachmentsModal, setShowAttachmentsModal] = useState(false);
 const [showCommentsModal, setShowCommentsModal] = useState(false);
 const [showGenerateReportModal, setShowGenerateReportModal] = useState(false);
 const [showDetailsModal, setShowDetailsModal] = useState(false);

 const [loadedIssues, setLoadedIssues] = useState<SiteIssue[]>([]);
 const [loadError, setLoadError] = useState<string | null>(null);
 const [submitting, setSubmitting] = useState(false);
 const [actionError, setActionError] = useState<string | null>(null);
 const [actionSuccess, setActionSuccess] = useState<string | null>(null);

 const refreshIssues = async () => {
   const rows = await projectManagementService.listSiteIssues();
   setLoadedIssues(Array.isArray(rows) ? (rows as unknown as SiteIssue[]) : []);
 };

 useEffect(() => {
   refreshIssues().catch((e) =>
     setLoadError(e instanceof Error ? e.message : 'Failed to load site issues')
   );
 }, []);

 const runAction = async (fn: () => Promise<void>, success: string, close: () => void) => {
   setSubmitting(true);
   setActionError(null);
   setActionSuccess(null);
   try {
     await fn();
     await refreshIssues();
     setActionSuccess(success);
     close();
   } catch (err) {
     setActionError(err instanceof Error ? err.message : 'Action failed');
   } finally {
     setSubmitting(false);
   }
 };

 const updateSelectedIssue = (patch: Partial<SiteIssue>, success: string, close: () => void) => {
   if (!selectedIssue) { close(); return; }
   runAction(
     () => projectManagementService.updateSiteIssue(selectedIssue.id, patch as any).then(() => undefined),
     success,
     close
   );
 };

 /** The issue's comments with a new one added, or undefined when nothing was typed. */
 const withComment = (text?: string): string[] | undefined =>
  text?.trim()
   ? [...(selectedIssue?.comments ?? []), `${localDay()} ${currentActorName()}: ${text.trim()}`]
   : undefined;

 const resolutionDays = loadedIssues
  .filter((i) => i.actualResolutionDate && i.reportedDate)
  .map((i) => Math.max(0, (Date.parse(i.actualResolutionDate!) - Date.parse(i.reportedDate)) / 86_400_000));

 const stats = {
  totalIssues: loadedIssues.length,
  open: loadedIssues.filter(i => i.status === 'Open').length,
  inProgress: loadedIssues.filter(i => i.status === 'In Progress').length,
  resolved: loadedIssues.filter(i => i.status === 'Resolved').length,
  closed: loadedIssues.filter(i => i.status === 'Closed').length,
  critical: loadedIssues.filter(i => i.severity === 'Critical').length,
  avgResolutionTime: resolutionDays.length
   ? Math.round((resolutionDays.reduce((a, b) => a + b, 0) / resolutionDays.length) * 10) / 10
   : null,
 };

 const filteredIssues = loadedIssues.filter((issue) => {
  const matchesSearch =
   (issue.issueNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
   (issue.issueTitle ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
   (issue.projectName ?? '').toLowerCase().includes(searchQuery.toLowerCase());
  const matchesStatus = filterStatus === 'all' || issue.status === filterStatus;
  const matchesSeverity = filterSeverity === 'all' || issue.severity === filterSeverity;
  const matchesType = filterType === 'all' || issue.issueType === filterType;
  return matchesSearch && matchesStatus && matchesSeverity && matchesType;
 });


 const getStatusColor = (status: string) => {
  switch (status) {
   case 'Open':
    return 'bg-yellow-100 text-yellow-800';
   case 'In Progress':
    return 'bg-blue-100 text-blue-800';
   case 'Resolved':
    return 'bg-green-100 text-green-800';
   case 'Closed':
    return 'bg-gray-100 text-gray-800';
   case 'Reopened':
    return 'bg-red-100 text-red-800';
   default:
    return 'bg-gray-100 text-gray-800';
  }
 };

 const getSeverityColor = (severity: string) => {
  switch (severity) {
   case 'Critical':
    return 'bg-red-100 text-red-800';
   case 'High':
    return 'bg-orange-100 text-orange-800';
   case 'Medium':
    return 'bg-yellow-100 text-yellow-800';
   case 'Low':
    return 'bg-green-100 text-green-800';
   default:
    return 'bg-gray-100 text-gray-800';
  }
 };

 const getStatusIcon = (status: string) => {
  switch (status) {
   case 'Closed':
   case 'Resolved':
    return <CheckCircle className="h-4 w-4 text-green-600" />;
   case 'In Progress':
    return <Clock className="h-4 w-4 text-blue-600" />;
   case 'Open':
   case 'Reopened':
    return <AlertTriangle className="h-4 w-4 text-yellow-600" />;
   default:
    return null;
  }
 };

 // Handler functions
 const handleReportIssue = (data: any) => {
  runAction(
   () => projectManagementService.createSiteIssue({
    ...(data ?? {}),
    reportedDate: data?.reportedDate ?? new Date().toISOString().slice(0, 10),
    status: data?.status ?? 'Open',
   }).then(() => undefined),
   'Issue reported',
   () => setShowReportModal(false)
  );
 };

 const handleEditIssue = (data: any) => {
  updateSelectedIssue(data ?? {}, 'Issue updated', () => { setShowEditModal(false); setSelectedIssue(null); });
 };

 const handleAssignIssue = (data: any) => {
  updateSelectedIssue(
   { assignedTo: data.assignedTo, targetDate: data.targetDate || undefined, priority: data.priority, comments: withComment(data.remarks) },
   'Issue assigned',
   () => { setShowAssignModal(false); setSelectedIssue(null); }
  );
 };

 const handleUpdateStatus = (data: any) => {
  const done = data.status === 'Resolved' || data.status === 'Closed';
  updateSelectedIssue(
   {
    status: data.status,
    actualResolutionDate: done ? selectedIssue?.actualResolutionDate || localDay() : null,
    comments: withComment(data.remarks && `${data.status}: ${data.remarks}`),
   },
   'Status updated',
   () => { setShowStatusModal(false); setSelectedIssue(null); }
  );
 };

 const handleAddRootCause = (data: any) => {
  updateSelectedIssue(data, 'Root cause added', () => { setShowRootCauseModal(false); setSelectedIssue(null); });
 };

 const handleAddSolution = (data: any) => {
  updateSelectedIssue(data, 'Solution added', () => { setShowSolutionModal(false); setSelectedIssue(null); });
 };

 const handleAddResolution = ({ resolutionDate, ...data }: any) => {
  updateSelectedIssue(
   { ...data, actualResolutionDate: resolutionDate || localDay(), status: 'Resolved' },
   'Resolution recorded',
   () => { setShowResolutionModal(false); setSelectedIssue(null); }
  );
 };

 const handleAddPreventive = (data: any) => {
  updateSelectedIssue(data, 'Preventive measures added', () => { setShowPreventiveModal(false); setSelectedIssue(null); });
 };

 // Files are stored as attachments of the issue; the issue keeps the count.
 const handleUploadAttachments = (data: { files: File[]; description: string }) => {
  if (!selectedIssue) return;
  const issueId = selectedIssue.id;
  runAction(
   async () => {
    for (const file of data.files) {
     await AttachmentsService.upload(file, SITE_ISSUE_ATTACHMENT_ENTITY, issueId);
    }
    const stored = await AttachmentsService.list(SITE_ISSUE_ATTACHMENT_ENTITY, issueId);
    await projectManagementService.updateSiteIssue(issueId, { attachments: stored.length } as any);
   },
   'Attachments uploaded',
   () => { setShowAttachmentsModal(false); setSelectedIssue(null); }
  );
 };

 const handleAddComment = (data: { comment: string; isInternal: boolean }) => {
  updateSelectedIssue(
   { comments: withComment(data.isInternal ? `(internal) ${data.comment}` : data.comment) },
   'Comment added',
   () => { setShowCommentsModal(false); setSelectedIssue(null); }
  );
 };

 const handleGenerateReport = (data: IssueReportOptions) => {
  if (data.reportType === 'analytics') {
   const count = (key: 'issueType' | 'severity' | 'status') =>
    [...new Set(filteredIssues.map((i) => i[key]))].map((name) => ({ name, issues: filteredIssues.filter((i) => i[key] === name).length }));
   exportReport('Site issues by type and status', {
    issues: filteredIssues.length,
    averageResolutionDays: stats.avgResolutionTime ?? '',
    byType: count('issueType'),
    bySeverity: count('severity'),
    byStatus: count('status'),
   });
  } else {
   exportReport(
    'Site issues',
    filteredIssues.map((i) => ({
     issueNumber: i.issueNumber,
     project: i.projectName,
     title: i.issueTitle,
     type: i.issueType,
     severity: i.severity,
     priority: i.priority,
     status: i.status,
     reportedDate: i.reportedDate,
     assignedTo: i.assignedTo,
     targetDate: i.targetDate,
     ...(data.includePhotos ? { attachments: i.attachments } : {}),
     ...(data.includeRootCause ? { rootCause: i.rootCause } : {}),
     ...(data.includeSolution ? { proposedSolution: i.proposedSolution } : {}),
     ...(data.includeResolution ? { resolutionDetails: i.resolutionDetails, resolvedOn: i.actualResolutionDate } : {}),
     ...(data.includePreventive ? { preventiveMeasures: i.preventiveMeasures } : {}),
    })),
   );
  }
  setShowGenerateReportModal(false);
  setSelectedIssue(null);
 };

 // Helper functions to open modals with selected issue
 const openEditModal = (issue: SiteIssue) => {
  setSelectedIssue(issue);
  setShowEditModal(true);
 };

 const openAssignModal = (issue: SiteIssue) => {
  setSelectedIssue(issue);
  setShowAssignModal(true);
 };

 const openStatusModal = (issue: SiteIssue) => {
  setSelectedIssue(issue);
  setShowStatusModal(true);
 };

 const openRootCauseModal = (issue: SiteIssue) => {
  setSelectedIssue(issue);
  setShowRootCauseModal(true);
 };

 const openSolutionModal = (issue: SiteIssue) => {
  setSelectedIssue(issue);
  setShowSolutionModal(true);
 };

 const openResolutionModal = (issue: SiteIssue) => {
  setSelectedIssue(issue);
  setShowResolutionModal(true);
 };

 const openPreventiveModal = (issue: SiteIssue) => {
  setSelectedIssue(issue);
  setShowPreventiveModal(true);
 };

 const openAttachmentsModal = (issue: SiteIssue) => {
  setSelectedIssue(issue);
  setShowAttachmentsModal(true);
 };

 const openCommentsModal = (issue: SiteIssue) => {
  setSelectedIssue(issue);
  setShowCommentsModal(true);
 };

 const openDetailsModal = (issue: SiteIssue) => {
  setSelectedIssue(issue);
  setShowDetailsModal(true);
 };

 return (
  <div className="p-3 space-y-2">
   {loadError && (
    <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>
   )}
   {actionError && (
    <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{actionError}</div>
   )}
   {actionSuccess && (
    <div className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">{actionSuccess}</div>
   )}
   {/* Header */}
   <div className="flex justify-between items-start">
    <div>
     <h1 className="text-xl font-semibold text-gray-900">Site Issue Tracking</h1>
     <p className="text-gray-600 mt-1">Real-time tracking and resolution of site issues</p>
    </div>
    <div className="flex items-center space-x-3">
     <Button
      onClick={() => setShowGenerateReportModal(true)}
     >
      <FileText />
      <span>Generate Report</span>
     </Button>
     <Button
      onClick={() => setShowReportModal(true)}
      disabled={submitting}
     >
      <Plus />
      <span>{submitting ? 'Saving…' : 'Report Issue'}</span>
     </Button>
    </div>
   </div>

   {/* Statistics Cards */}
   <div className="grid grid-cols-1 md:grid-cols-7 gap-2">
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Total Issues</p>
       <p className="text-xl font-semibold text-gray-900">{stats.totalIssues}</p>
      </div>
      <AlertTriangle className="h-5 w-5 text-blue-600" />
     </div>
    </div>
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Open</p>
       <p className="text-xl font-semibold text-yellow-600">{stats.open}</p>
      </div>
      <AlertTriangle className="h-5 w-5 text-yellow-600" />
     </div>
    </div>
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">In Progress</p>
       <p className="text-xl font-semibold text-gray-900">{stats.inProgress}</p>
      </div>
      <Clock className="h-5 w-5 text-blue-600" />
     </div>
    </div>
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Resolved</p>
       <p className="text-xl font-semibold text-green-600">{stats.resolved}</p>
      </div>
      <CheckCircle className="h-5 w-5 text-green-600" />
     </div>
    </div>
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Closed</p>
       <p className="text-xl font-semibold text-gray-600">{stats.closed}</p>
      </div>
      <XCircle className="h-5 w-5 text-gray-600" />
     </div>
    </div>
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Critical</p>
       <p className="text-xl font-semibold text-red-600">{stats.critical}</p>
      </div>
      <AlertTriangle className="h-5 w-5 text-red-600" />
     </div>
    </div>
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Avg Resolution</p>
       <p className="text-xl font-semibold text-gray-900">{stats.avgResolutionTime === null ? '-' : `${stats.avgResolutionTime}d`}</p>
      </div>
      <TrendingUp className="h-5 w-5 text-purple-600" />
     </div>
    </div>
   </div>

   {/* Filters */}
   <div className="bg-white p-3 rounded-lg border border-gray-200">
    <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
     <div className="md:col-span-2">
      <label className="block text-sm font-medium text-gray-700 mb-1">Search</label>
      <input
       type="text"
       placeholder="Search by issue number, title, project..."
       value={searchQuery}
       onChange={(e) => setSearchQuery(e.target.value)}
       className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
      />
     </div>
     <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
      <select
       value={filterStatus}
       onChange={(e) => setFilterStatus(e.target.value)}
       className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
      >
       <option value="all">All Status</option>
       <option value="Open">Open</option>
       <option value="In Progress">In Progress</option>
       <option value="Resolved">Resolved</option>
       <option value="Closed">Closed</option>
       <option value="Reopened">Reopened</option>
      </select>
     </div>
     <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">Severity</label>
      <ListSelect list="severity_planning" keepEmpty
       value={filterSeverity}
       onChange={(e) => setFilterSeverity(e.target.value)}
       className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
      >
        <option value="all">All Severity</option>
      </ListSelect>
     </div>
     <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
      <ListSelect list="projects_site_issues_issue_type" keepEmpty
       value={filterType}
       onChange={(e) => setFilterType(e.target.value)}
       className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
      >
        <option value="all">All Types</option>
      </ListSelect>
     </div>
    </div>
   </div>

   {/* Issues Table */}
   <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
    <div className="overflow-x-auto">
     <DataGrid search={false}>
      <thead>
       <tr>
        <th>
         Issue Details
        </th>
        <th>
         Project / Location
        </th>
        <th>
         Type / Severity
        </th>
        <th>
         Reported By
        </th>
        <th>
         Impact
        </th>
        <th>
         Status
        </th>
        <th className="text-center">
         Actions
        </th>
       </tr>
      </thead>
      <tbody>
       {filteredIssues.map((issue) => (
        <tr key={issue.id}>
         <td>
          <div>
           <div className="font-medium text-gray-900">{issue.issueNumber}</div>
           <div className="text-gray-600">{issue.issueTitle}</div>
           <div className="text-xs text-gray-500">{issue.reportedDate}</div>
          </div>
         </td>
         <td>
          <div className="text-gray-900">{issue.projectId}</div>
          <div className="text-xs text-gray-600">{issue.projectName}</div>
          <div className="text-xs text-gray-500">{issue.location}</div>
         </td>
         <td>
          <div className="space-y-1">
           <div className="text-gray-900">{issue.issueType}</div>
           <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getSeverityColor(issue.severity)}`}>
            {issue.severity}
           </span>
          </div>
         </td>
         <td>
          <div className="text-gray-900">{issue.reportedBy}</div>
          <div className="text-xs text-gray-500">{issue.reportedByRole}</div>
         </td>
         <td>
          <div className="text-xs">
           {issue.costImpact > 0 && (
            <div className="text-red-600">Cost: {compactMoney(Number(issue.costImpact) || 0)}</div>
           )}
           {issue.scheduleImpact > 0 && (
            <div className="text-orange-600">Schedule: +{issue.scheduleImpact}d</div>
           )}
           {issue.costImpact === 0 && issue.scheduleImpact === 0 && (
            <div className="text-green-600">No impact</div>
           )}
          </div>
         </td>
         <td>
          <div className="flex items-center space-x-2">
           {getStatusIcon(issue.status)}
           <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(issue.status)}`}>
            {issue.status}
           </span>
          </div>
         </td>
         <td>
          <div className="flex flex-wrap gap-1">
           <Button
            variant="ghost"
            size="icon"
            onClick={() => openDetailsModal(issue)}
            className="h-7 w-7"
            title="View Details"
           >
            <Eye />
           </Button>
           <Button
            variant="ghost"
            size="icon"
            onClick={() => openEditModal(issue)}
            className="h-7 w-7"
            title="Edit"
           >
            <Edit />
           </Button>
           <Button
            variant="ghost"
            size="icon"
            onClick={() => openAssignModal(issue)}
            className="h-7 w-7"
            title="Assign"
           >
            <Users />
           </Button>
           <Button
            variant="ghost"
            size="icon"
            onClick={() => openStatusModal(issue)}
            className="h-7 w-7"
            title="Update Status"
           >
            <TrendingUp />
           </Button>
           <Button
            variant="ghost"
            size="icon"
            onClick={() => openRootCauseModal(issue)}
            className="text-red-700 h-7 w-7"
            title="Root Cause"
           >
            <AlertTriangle />
           </Button>
           <Button
            variant="ghost"
            size="icon"
            onClick={() => openSolutionModal(issue)}
            className="h-7 w-7"
            title="Add Solution"
           >
            <CheckCircle />
           </Button>
           <Button
            variant="ghost"
            size="icon"
            onClick={() => openResolutionModal(issue)}
            className="h-7 w-7"
            title="Add Resolution"
           >
            <CheckCircle />
           </Button>
           <Button
            variant="ghost"
            size="icon"
            onClick={() => openPreventiveModal(issue)}
            className="h-7 w-7"
            title="Preventive Measures"
           >
            <Shield />
           </Button>
           <Button
            variant="ghost"
            size="icon"
            onClick={() => openAttachmentsModal(issue)}
            className="h-7 w-7"
            title="Upload Files"
           >
            <Upload />
           </Button>
           <Button
            variant="ghost"
            size="icon"
            onClick={() => openCommentsModal(issue)}
            className="h-7 w-7"
            title="Add Comment"
           >
            <MessageSquare />
           </Button>
          </div>
         </td>
        </tr>
       ))}
      </tbody>
     </DataGrid>
    </div>

    {/* Pagination */}
   </div>

   {/* All Modals */}
   <ReportIssueModal
    isOpen={showReportModal}
    onClose={() => setShowReportModal(false)}
    onReport={handleReportIssue}
   />

   <EditIssueModal key={`EditIssueModal-${showEditModal}`}
    isOpen={showEditModal}
    onClose={() => {
     setShowEditModal(false);
     setSelectedIssue(null);
    }}
    onEdit={handleEditIssue}
    issue={selectedIssue}
   />

   <AssignIssueModal key={`AssignIssueModal-${showAssignModal}`}
    isOpen={showAssignModal}
    onClose={() => {
     setShowAssignModal(false);
     setSelectedIssue(null);
    }}
    onAssign={handleAssignIssue}
    issue={selectedIssue}
   />

   <UpdateStatusModal key={`UpdateStatusModal-${showStatusModal}`}
    isOpen={showStatusModal}
    onClose={() => {
     setShowStatusModal(false);
     setSelectedIssue(null);
    }}
    onUpdate={handleUpdateStatus}
    issue={selectedIssue}
   />

   <AddRootCauseModal key={`AddRootCauseModal-${showRootCauseModal}`}
    isOpen={showRootCauseModal}
    onClose={() => {
     setShowRootCauseModal(false);
     setSelectedIssue(null);
    }}
    onAdd={handleAddRootCause}
    issue={selectedIssue}
   />

   <AddSolutionModal key={`AddSolutionModal-${showSolutionModal}`}
    isOpen={showSolutionModal}
    onClose={() => {
     setShowSolutionModal(false);
     setSelectedIssue(null);
    }}
    onAdd={handleAddSolution}
    issue={selectedIssue}
   />

   <AddResolutionModal
    isOpen={showResolutionModal}
    onClose={() => {
     setShowResolutionModal(false);
     setSelectedIssue(null);
    }}
    onAdd={handleAddResolution}
    issue={selectedIssue}
   />

   <AddPreventiveMeasuresModal key={`AddPreventiveMeasuresModal-${showPreventiveModal}`}
    isOpen={showPreventiveModal}
    onClose={() => {
     setShowPreventiveModal(false);
     setSelectedIssue(null);
    }}
    onAdd={handleAddPreventive}
    issue={selectedIssue}
   />

   <UploadAttachmentsModal
    isOpen={showAttachmentsModal}
    onClose={() => {
     setShowAttachmentsModal(false);
     setSelectedIssue(null);
    }}
    onUpload={handleUploadAttachments}
    issue={selectedIssue}
   />

   <AddCommentsModal
    isOpen={showCommentsModal}
    onClose={() => {
     setShowCommentsModal(false);
     setSelectedIssue(null);
    }}
    onAdd={handleAddComment}
    issue={selectedIssue}
   />

   <GenerateReportModal
    isOpen={showGenerateReportModal}
    onClose={() => {
     setShowGenerateReportModal(false);
     setSelectedIssue(null);
    }}
    onGenerate={handleGenerateReport}
    issue={selectedIssue}
   />

   <ViewFullDetailsModal
    isOpen={showDetailsModal}
    onClose={() => {
     setShowDetailsModal(false);
     setSelectedIssue(null);
    }}
    issue={selectedIssue}
   />
  </div>
 );
}
