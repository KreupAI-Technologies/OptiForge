'use client';

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { projectIssuesService, IssueRecord, IssueActivity, IssueLink } from '@/services/project-issues.service';
import { MasterDataService } from '@/services/master-data.service';
import { exportToCsv } from '@/lib/export';
import {
  Search,
  Plus,
  AlertTriangle,
  AlertCircle,
  CheckCircle,
  Clock,
  TrendingUp,
  Edit,
  User,
  Calendar,
  Shield,
  MoreVertical,
  MessageSquare,
  Paperclip,
  Link as LinkIcon,
  ArrowUp,
  XCircle,
  Target,
  FileText,
  BarChart3,
} from 'lucide-react';
import {
 LogIssueModal,
 EditIssueModal,
 AssignIssueModal,
 UpdateStatusModal,
 AddCommentModal,
 AttachFilesModal,
 LinkItemsModal,
 EscalateIssueModal,
 ResolveIssueModal,
 CloseIssueModal,
 ImpactAnalysisModal,
 RootCauseModal,
 IssueReportModal,
 BulkUpdateModal,
 IssueBoardModal,
} from '@/components/project-management/IssueModals';
import { companyCurrency } from '@/lib/currency';
import { ListSelect } from '@/components/ui/ListSelect';

interface IssueRisk {
 id: string;
 number: string;
 title: string;
 type: 'Issue' | 'Risk';
 category: 'Technical' | 'Financial' | 'Resource' | 'Schedule' | 'Quality' | 'Safety' | 'Client';
 projectNumber: string;
 projectName: string;
 description: string;
 impact: 'Critical' | 'High' | 'Medium' | 'Low';
 probability: 'Very High' | 'High' | 'Medium' | 'Low';
 status: 'Open' | 'In Progress' | 'Resolved' | 'Closed' | 'Deferred';
 priority: 'P1' | 'P2' | 'P3' | 'P4';
 raisedBy: string;
 assignedTo: string;
 raisedDate: string;
 targetDate: string;
 resolvedDate?: string;
 mitigationPlan: string;
 costImpact: number;
 scheduleImpact: number;
 activity?: IssueActivity[];
 links?: IssueLink[];
}

export default function IssuesRisksPage() {
 const [items, setItems] = useState<IssueRisk[]>([]);
 const [loading, setLoading] = useState(true);
 const [error, setError] = useState<string | null>(null);

 const [notice, setNotice] = useState<string | null>(null);
 const toItem = (r: IssueRecord): IssueRisk => ({
  ...r,
  type: (r.type as IssueRisk['type']) || 'Issue',
  category: (r.category as IssueRisk['category']) || 'Technical',
  impact: (r.impact as IssueRisk['impact']) || 'Medium',
  probability: (r.probability as IssueRisk['probability']) || 'Medium',
  status: (r.status as IssueRisk['status']) || 'Open',
  priority: (r.priority as IssueRisk['priority']) || 'P3',
 });

 const reload = React.useCallback(async () => {
  try {
   setLoading(true);
   setError(null);
   setItems((await projectIssuesService.list()).map(toItem));
  } catch (e) {
   setError((e as Error).message || 'Failed to load issues');
   setItems([]);
  } finally {
   setLoading(false);
  }
 }, []);

 // Issues keep the project's number; its page opens by id.
 const [projectIds, setProjectIds] = useState<Record<string, string>>({});
 useEffect(() => {
  MasterDataService.getProjects()
   .then((rows) => setProjectIds(Object.fromEntries((rows as any[]).map((p) => [p.projectCode ?? p.code, p.id]))))
   .catch(() => setProjectIds({}));
 }, []);

 useEffect(() => {
  reload();
  // /project-management/issues?new=1 opens the log dialog (linked from the execution pages).
  if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('new') === '1') {
   setModals((m) => ({ ...m, logIssue: true }));
  }
 }, [reload]);
 const [searchTerm, setSearchTerm] = useState('');
 const [typeFilter, setTypeFilter] = useState('All');
 const [statusFilter, setStatusFilter] = useState('All');
 const [impactFilter, setImpactFilter] = useState('All');
 const [currentPage, setCurrentPage] = useState(1);
 const itemsPerPage = 10;

 // Modal states
 const [modals, setModals] = useState({
  logIssue: false,
  editIssue: false,
  assignIssue: false,
  updateStatus: false,
  addComment: false,
  attachFiles: false,
  linkItems: false,
  escalateIssue: false,
  resolveIssue: false,
  closeIssue: false,
  impactAnalysis: false,
  rootCause: false,
  issueReport: false,
  bulkUpdate: false,
  issueBoard: false,
 });

 const [selectedIssue, setSelectedIssue] = useState<IssueRisk | null>(null);
 const [selectedIssues, setSelectedIssues] = useState<IssueRisk[]>([]);
 const [showIssueMenu, setShowIssueMenu] = useState<string | null>(null);

 const openModal = (modalName: keyof typeof modals, issue?: IssueRisk) => {
  if (issue) setSelectedIssue(issue);
  setModals({ ...modals, [modalName]: true });
 };

 const closeModal = (modalName: keyof typeof modals) => {
  setModals({ ...modals, [modalName]: false });
  setSelectedIssue(null);
 };

 /** Runs one issue action against the API, then shows the saved row. */
 const act = async (label: string, fn: () => Promise<IssueRecord | void>) => {
  try {
   setError(null);
   const row = await fn();
   if (row) {
    const item = toItem(row);
    setItems((prev) => (prev.some((i) => i.id === item.id) ? prev.map((i) => (i.id === item.id ? item : i)) : [item, ...prev]));
   }
   setNotice(label);
  } catch (e) {
   setError((e as Error).message);
  }
 };

 const handleModalSubmit = async (modalName: string, data: any, issue: IssueRisk | null = selectedIssue) => {
  const id = issue?.id ?? '';
  switch (modalName) {
   case 'logIssue':
    return act('Issue logged', () => projectIssuesService.create(data));
   case 'editIssue':
    return act('Issue saved', () => projectIssuesService.update(id, data));
   case 'assignIssue':
    return act(`Assigned to ${data.assignedTo}`, () => projectIssuesService.assign(id, data.assignedTo, data.comment));
   case 'updateStatus':
    if (data.status === 'Resolved') return act('Issue resolved', () => projectIssuesService.resolve(id, { resolution: data.comment || 'Resolved' }));
    if (data.status === 'Closed') return act('Issue closed', () => projectIssuesService.close(id, { verified: true, closureNotes: data.comment }));
    return act(`Status set to ${data.status}`, () => projectIssuesService.setStatus(id, data.status, data.comment));
   case 'addComment':
    return act('Comment added', () => projectIssuesService.comment(id, data.comment, data.isPrivate));
   case 'attachFiles':
    return act(`${(data as File[]).length} file(s) uploaded`, async () => {
     await projectIssuesService.upload(id, data as File[]);
    });
   case 'linkItems':
    return act('Item linked', () => projectIssuesService.link(id, data));
   case 'unlink':
    return act('Link removed', () => projectIssuesService.unlink(id, data.itemType, data.itemId));
   case 'escalateIssue':
    return act(`Escalated to ${data.escalateTo}`, () => projectIssuesService.escalate(id, data));
   case 'resolveIssue':
    return act('Issue resolved', () =>
     projectIssuesService.resolve(id, {
      resolution: data.resolution,
      actualCost: Number(data.actualCost) || 0,
      actualDays: Number(data.actualDays) || 0,
      lessonsLearned: data.lessonsLearned,
     }),
    );
   case 'closeIssue':
    return act('Issue closed', () => projectIssuesService.close(id, { verified: !!data.verified, closureNotes: data.closureNotes }));
   case 'rootCause':
    return act('Root cause saved', () => projectIssuesService.rootCause(id, data));
   case 'issueReport':
    exportToCsv(
     `issues-${String(data.reportType || 'summary').toLowerCase()}`,
     filteredItems.map(({ activity, links, ...i }) => i) as unknown as Record<string, unknown>[],
    );
    return;
   case 'bulkUpdate': {
    const action = data.action === 'assignee' ? 'assign' : data.action;
    try {
     const res = await projectIssuesService.bulk(selectedIssues.map((i) => i.id), action, data.value);
     await reload();
     setSelectedIssues([]);
     setNotice(`${(res.done ?? []).length} updated${(res.failed ?? []).length ? `; ${(res.failed ?? []).length} failed: ${(res.failed ?? []).map((f) => f.error).join('; ')}` : ''}`);
    } catch (e) {
     setError((e as Error).message);
    }
    return;
   }
  }
 };

 // Calculate statistics
 const stats = {
  total: items.length,
  issues: items.filter(i => i.type === 'Issue').length,
  risks: items.filter(i => i.type === 'Risk').length,
  critical: items.filter(i => i.impact === 'Critical' && i.status !== 'Resolved' && i.status !== 'Closed').length,
  open: items.filter(i => i.status === 'Open').length,
  inProgress: items.filter(i => i.status === 'In Progress').length,
  totalCostImpact: items.filter(i => i.status !== 'Resolved' && i.status !== 'Closed').reduce((sum, i) => sum + (Number(i.costImpact) || 0), 0),
 };

 // Filter items
 const filteredItems = items.filter(item => {
  const matchesSearch =
   (item.title ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
   (item.number ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
   (item.projectName ?? '').toLowerCase().includes(searchTerm.toLowerCase());
  const matchesType = typeFilter === 'All' || item.type === typeFilter;
  const matchesStatus = statusFilter === 'All' || item.status === statusFilter;
  const matchesImpact = impactFilter === 'All' || item.impact === impactFilter;
  return matchesSearch && matchesType && matchesStatus && matchesImpact;
 });

 // Pagination
 const totalPages = Math.ceil(filteredItems.length / itemsPerPage);
 const startIndex = (currentPage - 1) * itemsPerPage;
 const paginatedItems = filteredItems.slice(startIndex, startIndex + itemsPerPage);

 const getTypeColor = (type: string) => {
  return type === 'Issue' ? 'bg-red-100 text-red-700' : 'bg-orange-100 text-orange-700';
 };

 const getStatusColor = (status: string) => {
  switch (status) {
   case 'Resolved': return 'bg-green-100 text-green-700';
   case 'Closed': return 'bg-gray-100 text-gray-700';
   case 'In Progress': return 'bg-blue-100 text-blue-700';
   case 'Open': return 'bg-yellow-100 text-yellow-700';
   case 'Deferred': return 'bg-purple-100 text-purple-700';
   default: return 'bg-gray-100 text-gray-700';
  }
 };

 const getImpactColor = (impact: string) => {
  switch (impact) {
   case 'Critical': return 'bg-red-100 text-red-700';
   case 'High': return 'bg-orange-100 text-orange-700';
   case 'Medium': return 'bg-yellow-100 text-yellow-700';
   case 'Low': return 'bg-green-100 text-green-700';
   default: return 'bg-gray-100 text-gray-700';
  }
 };

 const getPriorityColor = (priority: string) => {
  switch (priority) {
   case 'P1': return 'bg-red-100 text-red-700';
   case 'P2': return 'bg-orange-100 text-orange-700';
   case 'P3': return 'bg-yellow-100 text-yellow-700';
   case 'P4': return 'bg-green-100 text-green-700';
   default: return 'bg-gray-100 text-gray-700';
  }
 };

 const formatCurrency = (amount: number) => {
  return new Intl.NumberFormat('en-IN', {
   style: 'currency',
   currency: companyCurrency(),
   minimumFractionDigits: 0,
  }).format(amount);
 };

 const formatDate = (dateString: string) => {
  return dateText(dateString, 'en-IN', {
   day: '2-digit',
   month: 'short',
   year: 'numeric',
  });
 };

 const isOverdue = (targetDate: string, status: string) => {
  if (status === 'Resolved' || status === 'Closed') return false;
  return new Date(targetDate) < new Date();
 };

 return (
  <div className="p-3 space-y-2">
   {loading && (
    <div className="text-sm text-gray-500">Loading issues…</div>
   )}
   {error && (
    <div className="text-sm text-red-600">{error}</div>
   )}
   {notice && (
    <div className="flex justify-between text-sm bg-green-50 border border-green-200 text-green-800 rounded px-3 py-2">
     <span>{notice}</span>
     <button onClick={() => setNotice(null)} className="text-green-700">✕</button>
    </div>
   )}
   {/* Header */}
   <div className="flex justify-between items-center">
    <div>
     <h1 className="text-xl font-semibold text-gray-900">Issues & Risks</h1>
     <p className="text-gray-600 mt-1">Track and manage project issues and risks</p>
    </div>
    <div className="flex gap-2">
     {selectedIssues.length > 0 && (
      <>
       <Button
        onClick={() => openModal('bulkUpdate')}
       >
        <CheckCircle />
        Bulk Update ({selectedIssues.length})
       </Button>
       <Button
        variant="outline"
        onClick={() => setSelectedIssues([])}
       >
        Clear
       </Button>
      </>
     )}
     <Button
      variant="outline"
      onClick={() => openModal('issueBoard')}
     >
      <BarChart3 />
      Board View
     </Button>
     <Button
      onClick={() => openModal('issueReport')}
     >
      <FileText />
      Generate Report
     </Button>
     <Button
      variant="destructive"
      onClick={() => openModal('logIssue')}
     >
      <Plus />
      Log Issue
     </Button>
    </div>
   </div>

   {/* Statistics Cards */}
   <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
    <div className="bg-white rounded-lg border border-gray-200 p-3">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Total Items</p>
       <p className="text-xl font-semibold text-gray-900 mt-1">{stats.total}</p>
      </div>
      <div className="flex-shrink-0 text-gray-400">
       <AlertTriangle className="h-4 w-4" />
      </div>
     </div>
     <div className="mt-2">
      <span className="text-sm text-red-600">{stats.issues} issues</span>
      <span className="text-sm text-gray-500 mx-2">·</span>
      <span className="text-sm text-orange-600">{stats.risks} risks</span>
     </div>
    </div>

    <div className="bg-white rounded-lg border border-gray-200 p-3">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Critical Items</p>
       <p className="text-xl font-semibold text-red-900 mt-1">{stats.critical}</p>
      </div>
      <div className="flex-shrink-0 text-gray-400">
       <AlertCircle className="h-4 w-4" />
      </div>
     </div>
     <div className="mt-2">
      <span className="text-sm text-red-600">Requires immediate attention</span>
     </div>
    </div>

    <div className="bg-white rounded-lg border border-gray-200 p-3">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Active Items</p>
       <p className="text-xl font-semibold text-gray-900 mt-1">{stats.open + stats.inProgress}</p>
      </div>
      <div className="flex-shrink-0 text-gray-400">
       <Clock className="h-4 w-4" />
      </div>
     </div>
     <div className="mt-2">
      <span className="text-sm text-gray-500">{stats.open} open · {stats.inProgress} in progress</span>
     </div>
    </div>

    <div className="bg-white rounded-lg border border-gray-200 p-3">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Cost Impact</p>
       <p className="text-xl font-semibold text-orange-900 mt-1">{formatCurrency(stats.totalCostImpact)}</p>
      </div>
      <div className="flex-shrink-0 text-gray-400">
       <TrendingUp className="h-4 w-4" />
      </div>
     </div>
     <div className="mt-2">
      <span className="text-sm text-gray-500">Estimated impact</span>
     </div>
    </div>
   </div>

   {/* Filters */}
   <div className="bg-white rounded-lg border border-gray-200 p-3">
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-2">
     {/* Search */}
     <div className="lg:col-span-2">
      <div className="relative">
       <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
       <input
        type="text"
        placeholder="Search issues and risks..."
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
        className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
       />
      </div>
     </div>

     {/* Type Filter */}
     <ListSelect list="projects_issues_type" keepEmpty
      value={typeFilter}
      onChange={(e) => setTypeFilter(e.target.value)}
      className="h-8 rounded border border-gray-300 px-2 text-sm"
     >
       <option value="All">All Types</option>
     </ListSelect>

     {/* Status Filter */}
     <select
      value={statusFilter}
      onChange={(e) => setStatusFilter(e.target.value)}
      className="h-8 rounded border border-gray-300 px-2 text-sm"
     >
      <option value="All">All Status</option>
      <option value="Open">Open</option>
      <option value="In Progress">In Progress</option>
      <option value="Resolved">Resolved</option>
      <option value="Closed">Closed</option>
      <option value="Deferred">Deferred</option>
     </select>

     {/* Impact Filter */}
     <ListSelect list="projects_issue_impact" keepEmpty
      value={impactFilter}
      onChange={(e) => setImpactFilter(e.target.value)}
      className="h-8 rounded border border-gray-300 px-2 text-sm"
     >
       <option value="All">All Impact</option>
     </ListSelect>
    </div>
   </div>

   {/* Issues & Risks List */}
   <div className="bg-white rounded-lg border border-gray-200">
    <div className="divide-y divide-gray-200">
     {paginatedItems.map((item) => {
      const overdue = isOverdue(item.targetDate, item.status);

      return (
       <div key={item.id} className="p-3 hover:bg-gray-50 transition-colors">
        <div className="flex items-start justify-between">
         <div className="flex items-start gap-2 flex-1">
          {/* Icon */}
          <div className={`w-12 h-12 rounded-lg flex items-center justify-center flex-shrink-0 ${
           item.impact === 'Critical' ? 'bg-red-100' :
           item.impact === 'High' ? 'bg-orange-100' :
           'bg-yellow-100'
          }`}>
           {item.type === 'Issue' ? (
            <AlertCircle className={`w-6 h-6 ${
             item.impact === 'Critical' ? 'text-red-600' :
             item.impact === 'High' ? 'text-orange-600' :
             'text-yellow-600'
            }`} />
           ) : (
            <Shield className={`w-6 h-6 ${
             item.impact === 'Critical' ? 'text-red-600' :
             item.impact === 'High' ? 'text-orange-600' :
             'text-yellow-600'
            }`} />
           )}
          </div>

          {/* Details */}
          <div className="flex-1">
           <div className="flex items-center gap-3 mb-2">
            <h3 className="text-sm font-semibold text-gray-900">{item.title}</h3>
            <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getTypeColor(item.type)}`}>
             {item.type}
            </span>
            <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(item.status)}`}>
             {item.status}
            </span>
            <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getImpactColor(item.impact)}`}>
             {item.impact} Impact
            </span>
            <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getPriorityColor(item.priority)}`}>
             {item.priority}
            </span>
            {overdue && (
             <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium bg-red-100 text-red-700">
              <AlertCircle className="w-3 h-3" />
              Overdue
             </span>
            )}
           </div>

           <p className="text-sm text-gray-600 mb-2">{item.description}</p>

           <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 mb-2">
            <div>
             <p className="text-xs text-gray-500">ID</p>
             <p className="text-sm font-medium text-gray-900">{item.number}</p>
            </div>
            <div>
             <p className="text-xs text-gray-500">Project</p>
             {projectIds[item.projectNumber] ? (
              <Link href={`/project-management/view/${projectIds[item.projectNumber]}`} className="text-sm font-medium text-blue-600 hover:text-blue-700">
               {item.projectNumber}
              </Link>
             ) : (
              <p className="text-sm font-medium text-gray-900">{item.projectNumber}</p>
             )}
             <p className="text-xs text-gray-500">{item.projectName}</p>
            </div>
            <div>
             <p className="text-xs text-gray-500">Category</p>
             <p className="text-sm font-medium text-gray-900">{item.category}</p>
            </div>
            <div>
             <p className="text-xs text-gray-500">Probability</p>
             <p className="text-sm font-medium text-gray-900">{item.probability}</p>
            </div>
           </div>

           {/* Impact */}
           <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 mb-2 bg-gray-50 rounded-lg p-3">
            <div>
             <p className="text-xs text-gray-500">Cost Impact</p>
             <p className="text-sm font-semibold text-orange-900">{formatCurrency(item.costImpact)}</p>
            </div>
            <div>
             <p className="text-xs text-gray-500">Schedule Impact</p>
             <p className="text-sm font-semibold text-red-900">{item.scheduleImpact} days</p>
            </div>
            <div>
             <p className="text-xs text-gray-500">Raised By</p>
             <div className="flex items-center gap-1 mt-1">
              <User className="w-3 h-3 text-gray-400" />
              <p className="text-sm font-medium text-gray-900">{item.raisedBy}</p>
             </div>
            </div>
            <div>
             <p className="text-xs text-gray-500">Assigned To</p>
             <div className="flex items-center gap-1 mt-1">
              <User className="w-3 h-3 text-gray-400" />
              <p className="text-sm font-medium text-gray-900">{item.assignedTo}</p>
             </div>
            </div>
           </div>

           {/* Dates */}
           <div className="flex items-center gap-3 text-sm mb-2">
            <div className="flex items-center gap-2">
             <Calendar className="w-4 h-4 text-gray-400" />
             <span className="text-gray-600">Raised:</span>
             <span className="font-medium text-gray-900">{formatDate(item.raisedDate)}</span>
            </div>
            <div className="flex items-center gap-2">
             <Calendar className="w-4 h-4 text-gray-400" />
             <span className="text-gray-600">Target:</span>
             <span className={`font-medium ${overdue ? 'text-red-600' : 'text-gray-900'}`}>
              {formatDate(item.targetDate)}
             </span>
            </div>
            {item.resolvedDate && (
             <div className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-green-600" />
              <span className="text-gray-600">Resolved:</span>
              <span className="font-medium text-green-900">{formatDate(item.resolvedDate)}</span>
             </div>
            )}
           </div>

           {/* Mitigation Plan */}
           <div className="bg-blue-50 rounded-lg p-3">
            <p className="text-xs text-gray-600 mb-1">Mitigation Plan</p>
            <p className="text-sm text-gray-900">{item.mitigationPlan}</p>
           </div>
          </div>
         </div>

         {/* Actions */}
         <div className="flex items-center gap-2 ml-4">
          <input
           type="checkbox"
           checked={selectedIssues.some(i => i.id === item.id)}
           onChange={(e) => {
            if (e.target.checked) {
             setSelectedIssues([...selectedIssues, item]);
            } else {
             setSelectedIssues(selectedIssues.filter(i => i.id !== item.id));
            }
           }}
           className="w-5 h-5 text-blue-600 rounded"
          />
          <div className="relative">
           <Button
            variant="ghost"
            size="icon"
            onClick={() => setShowIssueMenu(showIssueMenu === item.id ? null : item.id)}
           >
            <MoreVertical />
           </Button>
           {showIssueMenu === item.id && (
            <div className="absolute right-0 mt-2 w-56 bg-white rounded-lg shadow-xl border border-gray-200 z-10">
             <div className="py-1">
              <button
               onClick={() => {
                openModal('editIssue', item);
                setShowIssueMenu(null);
               }}
               className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-2"
              >
               <Edit className="w-4 h-4" />
               Edit Issue
              </button>
              <button
               onClick={() => {
                openModal('assignIssue', item);
                setShowIssueMenu(null);
               }}
               className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-2"
              >
               <User className="w-4 h-4" />
               Assign
              </button>
              <button
               onClick={() => {
                openModal('updateStatus', item);
                setShowIssueMenu(null);
               }}
               className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-2"
              >
               <CheckCircle className="w-4 h-4" />
               Update Status
              </button>
              <button
               onClick={() => {
                openModal('addComment', item);
                setShowIssueMenu(null);
               }}
               className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-2"
              >
               <MessageSquare className="w-4 h-4" />
               Add Comment
              </button>
              <button
               onClick={() => {
                openModal('attachFiles', item);
                setShowIssueMenu(null);
               }}
               className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-2"
              >
               <Paperclip className="w-4 h-4" />
               Attach Files
              </button>
              <button
               onClick={() => {
                openModal('linkItems', item);
                setShowIssueMenu(null);
               }}
               className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-2"
              >
               <LinkIcon className="w-4 h-4" />
               Link Items
              </button>
              <button
               onClick={() => {
                openModal('escalateIssue', item);
                setShowIssueMenu(null);
               }}
               className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-2"
              >
               <ArrowUp className="w-4 h-4" />
               Escalate
              </button>
              <button
               onClick={() => {
                openModal('impactAnalysis', item);
                setShowIssueMenu(null);
               }}
               className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-2"
              >
               <BarChart3 className="w-4 h-4" />
               Impact Analysis
              </button>
              <button
               onClick={() => {
                openModal('rootCause', item);
                setShowIssueMenu(null);
               }}
               className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-2"
              >
               <Target className="w-4 h-4" />
               Root Cause
              </button>
              <button
               onClick={() => {
                openModal('resolveIssue', item);
                setShowIssueMenu(null);
               }}
               className="w-full px-4 py-2 text-left text-sm text-green-700 hover:bg-green-50 flex items-center gap-2"
              >
               <CheckCircle className="w-4 h-4" />
               Resolve
              </button>
              <button
               onClick={() => {
                openModal('closeIssue', item);
                setShowIssueMenu(null);
               }}
               className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-2"
              >
               <XCircle className="w-4 h-4" />
               Close
              </button>
             </div>
            </div>
           )}
          </div>
         </div>
        </div>
       </div>
      );
     })}
    </div>

    {/* Pagination */}
    <div className="bg-gray-50 px-3 py-2 border-t border-gray-200 flex items-center justify-between">
     <div className="text-sm text-gray-700">
      Showing {startIndex + 1} to {Math.min(startIndex + itemsPerPage, filteredItems.length)} of{' '}
      {filteredItems.length} items
     </div>
     <div className="flex gap-2">
      <Button
       variant="outline"
       onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
       disabled={currentPage === 1}
      >
       Previous
      </Button>
      <Button
       variant="outline"
       onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
       disabled={currentPage === totalPages}
      >
       Next
      </Button>
     </div>
    </div>
   </div>

   {/* All Modals */}
   <LogIssueModal
    isOpen={modals.logIssue}
    onClose={() => closeModal('logIssue')}
    onSubmit={(data) => handleModalSubmit('logIssue', data)}
   />

   {selectedIssue && (
    <>
     <EditIssueModal
      isOpen={modals.editIssue}
      onClose={() => closeModal('editIssue')}
      issue={selectedIssue}
      onSubmit={(data) => handleModalSubmit('editIssue', data)}
     />

     <AssignIssueModal
      isOpen={modals.assignIssue}
      onClose={() => closeModal('assignIssue')}
      issue={selectedIssue}
      onSubmit={(data) => handleModalSubmit('assignIssue', data)}
     />

     <UpdateStatusModal
      isOpen={modals.updateStatus}
      onClose={() => closeModal('updateStatus')}
      issue={selectedIssue}
      onSubmit={(data) => handleModalSubmit('updateStatus', data)}
     />

     <AddCommentModal
      isOpen={modals.addComment}
      onClose={() => closeModal('addComment')}
      issue={selectedIssue}
      onSubmit={(data) => handleModalSubmit('addComment', data)}
     />

     <AttachFilesModal
      isOpen={modals.attachFiles}
      onClose={() => closeModal('attachFiles')}
      issue={selectedIssue}
      onSubmit={(files) => handleModalSubmit('attachFiles', files)}
     />

     <LinkItemsModal
      isOpen={modals.linkItems}
      onClose={() => closeModal('linkItems')}
      issue={selectedIssue}
      onSubmit={(data) => handleModalSubmit('linkItems', data)}
      onUnlink={(link) => handleModalSubmit('unlink', link)}
     />

     <EscalateIssueModal
      isOpen={modals.escalateIssue}
      onClose={() => closeModal('escalateIssue')}
      issue={selectedIssue}
      onSubmit={(data) => handleModalSubmit('escalateIssue', data)}
     />

     <ResolveIssueModal
      isOpen={modals.resolveIssue}
      onClose={() => closeModal('resolveIssue')}
      issue={selectedIssue}
      onSubmit={(data) => handleModalSubmit('resolveIssue', data)}
     />

     <CloseIssueModal
      isOpen={modals.closeIssue}
      onClose={() => closeModal('closeIssue')}
      issue={selectedIssue}
      onSubmit={(data) => handleModalSubmit('closeIssue', data)}
     />

     <ImpactAnalysisModal
      isOpen={modals.impactAnalysis}
      onClose={() => closeModal('impactAnalysis')}
      issue={selectedIssue}
     />

     <RootCauseModal
      isOpen={modals.rootCause}
      onClose={() => closeModal('rootCause')}
      issue={selectedIssue}
      onSubmit={(data) => handleModalSubmit('rootCause', data)}
     />
    </>
   )}

   <IssueReportModal
    isOpen={modals.issueReport}
    onClose={() => closeModal('issueReport')}
    onSubmit={(data) => handleModalSubmit('issueReport', data)}
   />

   <BulkUpdateModal
    isOpen={modals.bulkUpdate}
    onClose={() => closeModal('bulkUpdate')}
    selectedIssues={selectedIssues}
    onSubmit={(data) => handleModalSubmit('bulkUpdate', data)}
   />

   <IssueBoardModal
    isOpen={modals.issueBoard}
    onClose={() => closeModal('issueBoard')}
    issues={items}
   />
  </div>
 );
}
