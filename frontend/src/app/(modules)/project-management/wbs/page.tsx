'use client';

import { Button } from '@/components/ui/button';
import { percentOf } from '@/lib/date-text';
import React, { useState, useEffect, useCallback } from 'react';
import { apiError, pmPlanningService, ProjectOption, WbsNode, wbsService } from '@/services/pm-planning.service';
import { exportToCsv } from '@/lib/export';
import {
 Search,
 Plus,
 ChevronRight,
 ChevronDown,
 Edit,
 Trash2,
 CheckCircle,
 Clock,
 AlertCircle,
 FileText,
 Move,
 GitBranch,
 Eye,
 Users,
 TrendingUp,
 Download,
 Upload,
} from 'lucide-react';
import {
 AddWorkPackageModal,
 EditWBSItemModal,
 MoveWBSItemModal,
 DecomposeTaskModal,
 WBSDetailsModal,
 AssignResourcesModal,
 TrackProgressModal,
 WBSDependenciesModal,
 ExportWBSModal,
 ImportWBSTemplateModal,
} from '@/components/project-management/WBSModals';
import { companyCurrency, currencySign } from '@/lib/currency';

interface WBSNode {
 id: string;
 code: string;
 name: string;
 type: 'Phase' | 'Activity' | 'Task';
 level: number;
 parent: string | null;
 children: WBSNode[];
 progress: number;
 status: 'Not Started' | 'In Progress' | 'Completed' | 'On Hold';
 startDate: string;
 endDate: string;
 assignedTo: string;
 estimatedHours: number;
 actualHours: number;
 budget: number;
 actualCost: number;
}

export default function WBSPage() {
 const [wbsTree, setWbsTree] = useState<WBSNode[]>([]);
 const [flat, setFlat] = useState<WbsNode[]>([]);
 const [projects, setProjects] = useState<ProjectOption[]>([]);
 const [projectId, setProjectId] = useState('');
 const [people, setPeople] = useState<string[]>([]);
 const [templates, setTemplates] = useState<Array<{ id: string; name: string; packages: number }>>([]);
 const [error, setError] = useState<string | null>(null);
 const [loading, setLoading] = useState(true);

 const load = useCallback(async () => {
  setLoading(true);
  try {
   const rows = await wbsService.list(projectId || undefined);
   setFlat(rows);
   // Rebuild the nested tree from flat parentId-linked rows.
   const map = new Map<string, WBSNode>();
   rows.forEach((r) => {
    map.set(r.id, {
     ...(r as any),
     type: r.type as WBSNode['type'],
     status: r.status as WBSNode['status'],
     assignedTo: r.assignedTo ?? '',
     startDate: r.startDate ?? '',
     endDate: r.endDate ?? '',
     parent: r.parentId ?? null,
     children: [],
    });
   });
   const roots: WBSNode[] = [];
   map.forEach((node) => {
    if (node.parent && map.has(node.parent)) map.get(node.parent)!.children.push(node);
    else roots.push(node);
   });
   const byCode = (a: WBSNode, b: WBSNode) => String(a.code).localeCompare(String(b.code), undefined, { numeric: true });
   const sortTree = (ns: WBSNode[]) => { ns.sort(byCode); ns.forEach((n) => sortTree(n.children)); };
   sortTree(roots);
   setWbsTree(roots);
   setError(null);
  } catch (e) {
   setError(apiError(e, 'Failed to load the WBS'));
  } finally {
   setLoading(false);
  }
 }, [projectId]);

 useEffect(() => { load(); }, [load]);
 useEffect(() => {
  pmPlanningService.listProjects().then(setProjects).catch(() => setProjects([]));
  pmPlanningService.listPeople().then((ps) => setPeople(ps.map((p) => p.name)));
  wbsService.templates().then(setTemplates).catch(() => setTemplates([]));
 }, []);

 const [expandedNodes, setExpandedNodes] = useState<Set<string>>(new Set());
 const [searchTerm, setSearchTerm] = useState('');

 // Modal states
 const [showAddPackage, setShowAddPackage] = useState(false);
 const [showEditItem, setShowEditItem] = useState(false);
 const [showMoveItem, setShowMoveItem] = useState(false);
 const [showDecompose, setShowDecompose] = useState(false);
 const [showDetails, setShowDetails] = useState(false);
 const [showAssignResources, setShowAssignResources] = useState(false);
 const [showTrackProgress, setShowTrackProgress] = useState(false);
 const [showDependencies, setShowDependencies] = useState(false);
 const [showExport, setShowExport] = useState(false);
 const [showImportTemplate, setShowImportTemplate] = useState(false);
 const [selectedNode, setSelectedNode] = useState<WBSNode | null>(null);
 const [parentNode, setParentNode] = useState<WBSNode | null>(null);

 /** Run a save, reload the tree and close the modal; keep it open with the error on failure. */
 const save = async (fn: () => Promise<unknown>, close: () => void) => {
  try {
   await fn();
   setError(null);
   close();
   await load();
  } catch (e) {
   setError(apiError(e, 'Save failed'));
   close();
  }
 };

 // Modal handlers
 const handleAddPackage = (wp: any) =>
  save(
   () =>
    wbsService.create({
     name: wp.name,
     code: wp.code || undefined,
     type: wp.type,
     assignedTo: wp.assignedTo || undefined,
     startDate: wp.startDate || undefined,
     endDate: wp.endDate || undefined,
     estimatedHours: Number.isFinite(wp.estimatedHours) ? wp.estimatedHours : undefined,
     budget: Number.isFinite(wp.budget) ? wp.budget : undefined,
     description: [wp.description, wp.deliverables && `Deliverables: ${wp.deliverables}`].filter(Boolean).join('\n') || undefined,
     parentId: parentNode?.id ?? undefined,
     projectId: parentNode ? undefined : projectId || undefined,
    }),
   () => { setShowAddPackage(false); setParentNode(null); },
  );

 const handleEditItem = (updates: any) =>
  save(
   () => wbsService.update(selectedNode!.id, { name: updates.name, status: updates.status, progress: Number(updates.progress) }),
   () => setShowEditItem(false),
  );

 const handleMoveItem = (targetParent: string) =>
  save(() => wbsService.move(selectedNode!.id, targetParent === 'root' ? null : targetParent), () => setShowMoveItem(false));

 const handleDecompose = (subtasks: Array<{ name: string; hours: string }>) =>
  save(
   () =>
    wbsService.decompose(
     selectedNode!.id,
     subtasks.filter((s) => (s.name ?? '').trim()).map((s) => ({ name: (s.name ?? '').trim(), hours: s.hours ? Number(s.hours) : undefined })),
    ),
   () => setShowDecompose(false),
  );

 const handleAssignResources = (resources: string[]) =>
  save(() => wbsService.assign(selectedNode!.id, resources), () => setShowAssignResources(false));

 const handleTrackProgress = (p: any) =>
  save(
   () => wbsService.progress(selectedNode!.id, { progress: Number(p.progress), actualHours: Number(p.actualHours) || 0, notes: p.notes || undefined }),
   () => setShowTrackProgress(false),
  );

 const handleUpdateDependencies = (dependencies: string[]) =>
  save(() => wbsService.dependencies(selectedNode!.id, dependencies), () => setShowDependencies(false));

 const handleExport = (options: any) => {
  exportToCsv(
   'wbs',
   flat.map((n) => ({
    code: n.code, name: n.name, type: n.type, status: n.status, progress: n.progress,
    assignedTo: n.assignedTo, startDate: n.startDate, endDate: n.endDate,
    estimatedHours: n.estimatedHours, actualHours: n.actualHours, budget: n.budget, actualCost: n.actualCost,
   })) as unknown as Record<string, unknown>[],
  );
  setShowExport(false);
 };

 const handleImportTemplate = (templateId: string) =>
  save(() => wbsService.importTemplate(templateId, projectId || undefined), () => setShowImportTemplate(false));

 const handleDelete = (node: WBSNode) => {
  if (!window.confirm(`Delete ${node.code} ${node.name}?`)) return;
  save(() => wbsService.remove(node.id), () => undefined);
 };

 const openFor = (node: WBSNode, open: (v: boolean) => void) => {
  setSelectedNode(node);
  open(true);
 };

 const stats = {
  total: flat.length,
  phases: flat.filter((n) => n.type === 'Phase').length,
  completed: flat.filter((n) => n.status === 'Completed').length,
  inProgress: flat.filter((n) => n.status === 'In Progress').length,
  notStarted: flat.filter((n) => n.status === 'Not Started').length,
 };
 const pct = (n: number) => (stats.total ? percentOf(n, stats.total) : 0);
 const matches = (n: WBSNode): boolean =>
  !searchTerm ||
  [n.name, n.code, n.assignedTo].some((v) => String(v ?? '').toLowerCase().includes(searchTerm.toLowerCase())) ||
  (n.children ?? []).some(matches);

 const openEditModal = (node: WBSNode) => {
  setSelectedNode(node);
  setShowEditItem(true);
 };

 const openDetailsModal = (node: WBSNode) => {
  setSelectedNode(node);
  setShowDetails(true);
 };

 const toggleNode = (nodeId: string) => {
  const newExpanded = new Set(expandedNodes);
  if (newExpanded.has(nodeId)) {
   newExpanded.delete(nodeId);
  } else {
   newExpanded.add(nodeId);
  }
  setExpandedNodes(newExpanded);
 };

 const renderNode = (node: WBSNode): React.ReactNode => {
  if (!matches(node)) return null;
  const isExpanded = !expandedNodes.has(node.id) || !!searchTerm;
  const hasChildren = node.children && (node.children ?? []).length > 0;
  const indent = node.level * 32;

  const getStatusColor = (status: string) => {
   switch (status) {
    case 'Completed': return 'bg-green-100 text-green-700';
    case 'In Progress': return 'bg-blue-100 text-blue-700';
    case 'Not Started': return 'bg-gray-100 text-gray-700';
    case 'On Hold': return 'bg-yellow-100 text-yellow-700';
    default: return 'bg-gray-100 text-gray-700';
   }
  };

  const formatCurrency = (amount: number) => {
   return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: companyCurrency(),
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
   }).format(amount);
  };

  return (
   <div key={node.id}>
    <div
     className="flex items-center gap-3 p-3 hover:bg-gray-50 border-b border-gray-200 transition-colors"
     style={{ paddingLeft: `${16 + indent}px` }}
    >
     {/* Expand/Collapse Button */}
     <div className="w-6 flex items-center justify-center flex-shrink-0">
      {hasChildren && (
       <Button
        variant="ghost"
        onClick={() => toggleNode(node.id)}
       >
        {isExpanded ? (
         <ChevronDown className="w-4 h-4 text-gray-600" />
        ) : (
         <ChevronRight className="w-4 h-4 text-gray-600" />
        )}
       </Button>
      )}
     </div>

     {/* WBS Code */}
     <div className="w-20 flex-shrink-0">
      <span className="text-sm font-mono font-medium text-gray-700">{node.code}</span>
     </div>

     {/* Name & Type */}
     <div className="flex-1 min-w-0">
      <div className="flex items-center gap-2">
       <p className={`font-medium text-gray-900 truncate ${
        node.type === 'Phase' ? 'text-base' : 'text-sm'
       }`}>
        {node.name}
       </p>
       <span className="text-xs px-2 py-0.5 bg-gray-200 text-gray-600 rounded flex-shrink-0">
        {node.type}
       </span>
      </div>
      <p className="text-xs text-gray-500 mt-1">Assigned to: {node.assignedTo}</p>
     </div>

     {/* Progress */}
     <div className="w-32 flex-shrink-0">
      <div className="flex items-center gap-2">
       <div className="flex-1">
        <div className="w-full bg-gray-200 rounded-full h-2">
         <div
          className={`h-2 rounded-full ${
           node.status === 'Completed' ? 'bg-green-500' :
           node.status === 'In Progress' ? 'bg-blue-500' :
           'bg-gray-400'
          }`}
          style={{ width: `${node.progress}%` }}
         ></div>
        </div>
       </div>
       <span className="text-sm font-medium text-gray-700 w-10 text-right">
        {node.progress}%
       </span>
      </div>
     </div>

     {/* Status */}
     <div className="w-28 flex-shrink-0">
      <span className={`inline-flex items-center px-2 py-1 rounded text-xs font-medium ${getStatusColor(node.status)}`}>
       {node.status}
      </span>
     </div>

     {/* Hours */}
     <div className="w-24 flex-shrink-0 text-right">
      <p className="text-sm font-medium text-gray-900">
       {node.actualHours}h / {node.estimatedHours}h
      </p>
      <p className="text-xs text-gray-500">
       {node.estimatedHours > 0 ? percentOf(node.actualHours, node.estimatedHours) : 0}%
      </p>
     </div>

     {/* Budget */}
     <div className="w-32 flex-shrink-0 text-right">
      <p className="text-sm font-medium text-gray-900">{formatCurrency(node.actualCost)}</p>
      <p className="text-xs text-gray-500">{formatCurrency(node.budget)}</p>
     </div>

     {/* Actions */}
     <div className="w-64 flex-shrink-0 flex items-center justify-end gap-1">
      <Button
       variant="ghost"
       size="icon"
       onClick={() => openDetailsModal(node)}
       title="View Details"
      >
       <Eye />
      </Button>
      <Button
       variant="ghost"
       size="icon"
       onClick={() => openEditModal(node)}
       title="Edit"
      >
       <Edit />
      </Button>
      <Button
       variant="ghost"
       size="icon"
       onClick={() => {
        setSelectedNode(node);
        setShowTrackProgress(true);
       }}
       title="Track Progress"
      >
       <TrendingUp />
      </Button>
      <Button variant="ghost" size="icon" onClick={() => { setParentNode(node); setShowAddPackage(true); }} title="Add child work package">
       <Plus />
      </Button>
      <Button variant="ghost" size="icon" onClick={() => openFor(node, setShowDecompose)} title="Decompose into subtasks">
       <GitBranch />
      </Button>
      <Button variant="ghost" size="icon" onClick={() => openFor(node, setShowMoveItem)} title="Move">
       <Move />
      </Button>
      <Button variant="ghost" size="icon" onClick={() => openFor(node, setShowAssignResources)} title="Assign resources">
       <Users />
      </Button>
      <Button variant="ghost" size="icon" onClick={() => openFor(node, setShowDependencies)} title="Dependencies">
       <Clock />
      </Button>
      <Button variant="ghost" size="icon" onClick={() => handleDelete(node)} className="text-red-700" title="Delete">
       <Trash2 />
      </Button>
     </div>
    </div>

    {/* Render Children */}
    {hasChildren && isExpanded && (
     <div>
      {(node.children ?? []).map(child => renderNode(child))}
     </div>
    )}
   </div>
  );
 };

 return (
  <div className="w-full h-screen overflow-y-auto overflow-x-hidden">
   <div className="px-3 py-2 space-y-3">
   {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}
   {/* Header Actions */}
   <div className="flex justify-between items-center mb-2">
    <div className="flex items-center gap-3">
     <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="h-8 rounded border border-gray-300 px-2 text-sm">
      <option value="">All projects</option>
      {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
     </select>
     <Button
      variant="outline"
      onClick={() => setShowImportTemplate(true)}
     >
      <Upload />
      Import Template
     </Button>
    </div>
    <div className="flex items-center gap-3">
     <Button
      variant="outline"
      onClick={() => setShowExport(true)}
     >
      <Download />
      Export WBS
     </Button>
     <Button
      onClick={() => { setParentNode(null); setShowAddPackage(true); }}
     >
      <Plus />
      Add Work Package
     </Button>
    </div>
   </div>

   {/* Summary Stats */}
   <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
    <div className="bg-white rounded-lg border border-gray-200 p-3">
     <div className="flex items-center gap-2 mb-2">
      <FileText className="w-4 h-4 text-blue-600" />
      <p className="text-sm text-gray-600">Total Work Packages</p>
     </div>
     <p className="text-xl font-semibold text-gray-900">{stats.total}</p>
     <p className="text-xs text-gray-500 mt-1">{stats.phases} phases · {stats.total - stats.phases} other</p>
    </div>

    <div className="bg-white rounded-lg border border-gray-200 p-3">
     <div className="flex items-center gap-2 mb-2">
      <CheckCircle className="w-4 h-4 text-green-600" />
      <p className="text-sm text-gray-600">Completed</p>
     </div>
     <p className="text-xl font-semibold text-green-900">{stats.completed}</p>
     <p className="text-xs text-gray-500 mt-1">{pct(stats.completed)}% of work packages</p>
    </div>

    <div className="bg-white rounded-lg border border-gray-200 p-3">
     <div className="flex items-center gap-2 mb-2">
      <Clock className="w-4 h-4 text-blue-600" />
      <p className="text-sm text-gray-600">In Progress</p>
     </div>
     <p className="text-xl font-semibold text-gray-900">{stats.inProgress}</p>
     <p className="text-xs text-gray-500 mt-1">{pct(stats.inProgress)}% of work packages</p>
    </div>

    <div className="bg-white rounded-lg border border-gray-200 p-3">
     <div className="flex items-center gap-2 mb-2">
      <AlertCircle className="w-4 h-4 text-gray-600" />
      <p className="text-sm text-gray-600">Not Started</p>
     </div>
     <p className="text-xl font-semibold text-gray-900">{stats.notStarted}</p>
     <p className="text-xs text-gray-500 mt-1">{pct(stats.notStarted)}% of work packages</p>
    </div>
   </div>

   {/* Search & Filters */}
   <div className="bg-white rounded-lg border border-gray-200 p-3">
    <div className="relative">
     <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
     <input
      type="text"
      placeholder="Search work packages..."
      value={searchTerm}
      onChange={(e) => setSearchTerm(e.target.value)}
      className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
     />
    </div>
   </div>

   {/* WBS Tree */}
   <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
    {/* Header Row */}
    <div className="bg-gray-50 border-b border-gray-200 p-3 flex items-center gap-3 text-xs font-medium text-gray-600 capitalize">
     <div className="w-6"></div>
     <div className="w-20">Code</div>
     <div className="flex-1">Work Package Name</div>
     <div className="w-32">Progress</div>
     <div className="w-28">Status</div>
     <div className="w-24 text-right">Hours</div>
     <div className="w-32 text-right">Budget ({currencySign()})</div>
     <div className="w-20"></div>
    </div>

    {/* Tree Content */}
    <div>
     {loading && <div className="p-3 text-sm text-gray-500">Loading…</div>}
     {!loading && wbsTree.length === 0 && (
      <div className="p-3 text-sm text-gray-500 text-center">No work packages yet. Add one or import a template.</div>
     )}
     {wbsTree.map(node => renderNode(node))}
    </div>
   </div>

   {/* Modals */}
   <AddWorkPackageModal
    isOpen={showAddPackage}
    onClose={() => setShowAddPackage(false)}
    parentNode={parentNode}
    onAdd={handleAddPackage}
   />

   {selectedNode && (
    <React.Fragment key={selectedNode.id}>
     <EditWBSItemModal
      isOpen={showEditItem}
      onClose={() => setShowEditItem(false)}
      item={selectedNode}
      onUpdate={handleEditItem}
     />

     <MoveWBSItemModal
      isOpen={showMoveItem}
      onClose={() => setShowMoveItem(false)}
      item={selectedNode}
      nodes={flat}
      onMove={handleMoveItem}
     />

     <DecomposeTaskModal
      isOpen={showDecompose}
      onClose={() => setShowDecompose(false)}
      task={selectedNode}
      onDecompose={handleDecompose}
     />

     <WBSDetailsModal
      isOpen={showDetails}
      onClose={() => setShowDetails(false)}
      item={selectedNode}
     />

     <AssignResourcesModal
      isOpen={showAssignResources}
      onClose={() => setShowAssignResources(false)}
      item={selectedNode}
      people={people}
      onAssign={handleAssignResources}
     />

     <TrackProgressModal
      isOpen={showTrackProgress}
      onClose={() => setShowTrackProgress(false)}
      item={selectedNode}
      onUpdate={handleTrackProgress}
     />

     <WBSDependenciesModal
      isOpen={showDependencies}
      onClose={() => setShowDependencies(false)}
      item={selectedNode}
      nodes={flat}
      onUpdate={handleUpdateDependencies}
     />
    </React.Fragment>
   )}

   <ExportWBSModal
    isOpen={showExport}
    onClose={() => setShowExport(false)}
    onExport={handleExport}
   />

   <ImportWBSTemplateModal
    isOpen={showImportTemplate}
    onClose={() => setShowImportTemplate(false)}
    templates={templates}
    onImport={handleImportTemplate}
   />
   </div>
  </div>
 );
}
