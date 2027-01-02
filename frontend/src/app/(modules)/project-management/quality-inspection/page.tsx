'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { projectManagementService } from '@/services/ProjectManagementService';
import { exportToCsv } from '@/lib/export';
import { localDay } from '@/lib/local-day';
import { AttachmentsService } from '@/services/attachments.service';

/** Inspection photos are attachments of the inspection under this entity type. */
const QUALITY_INSPECTION_PHOTO_ENTITY = 'quality_inspection';
import {
 apiErrorMessage,
 downloadInspectionReport,
 listProjectRefs,
 pmInspections,
 type ProjectRef,
} from '@/services/pm-execution.service';
import { ClipboardCheck, CheckCircle, XCircle, AlertTriangle, Plus, Download, Eye, Camera, FileText } from 'lucide-react';
import {
 ScheduleInspectionModal,
 EditInspectionModal,
 UpdateChecklistModal,
 AddDefectModal,
 UploadPhotosModal,
 SignOffModal,
 UpdateStatusModal,
 AssignInspectorModal,
 AddChecklistItemModal,
 GenerateReportModal,
 ExportDataModal,
 ScheduleReInspectionModal,
 ViewFullDetailsModal,
 AddCorrectiveActionModal,
 ScheduleNextInspectionModal,
} from '@/components/project-management/QualityInspectionModals';

interface InspectionItem {
 id: string;
 checkPoint: string;
 criteria: string;
 result: 'Pass' | 'Fail' | 'NA' | 'Pending';
 remarks: string;
}

interface QualityInspection {
 id: string;
 inspectionNumber: string;
 projectId: string;
 projectName: string;
 inspectionDate: string;
 inspectionType: 'Pre-Installation' | 'During Installation' | 'Post-Installation' | 'Final Inspection' | 'Periodic';
 phase: string;
 workPackage: string;
 inspectorName: string;
 inspectorId: string;
 checklist: InspectionItem[];
 totalCheckPoints: number;
 passed: number;
 failed: number;
 notApplicable: number;
 pending: number;
 defectsList?: string[];
 overallStatus: 'Passed' | 'Failed' | 'Conditional Pass' | 'Pending';
 defects: number;
 criticalDefects: number;
 photos: number;
 signedOff: boolean;
 signOffBy: string;
 signOffDate: string;
 nextInspectionDate: string;
 remarks: string;
}

/** Older inspections store a checkpoint as { point, result: 'pass' }; the screen works with one shape. */
function toInspection(row: any): QualityInspection {
 const results: Record<string, string> = { pass: 'Pass', fail: 'Fail', na: 'NA', pending: 'Pending' };
 return {
  ...row,
  checklist: (Array.isArray(row?.checklist) ? row.checklist : []).map((c: any, i: number) => ({
   ...c,
   id: c.id ?? `cp-${i + 1}`,
   checkPoint: c.checkPoint ?? c.point ?? '',
   criteria: c.criteria ?? '',
   remarks: c.remarks ?? '',
   result: results[String(c.result ?? 'pending').toLowerCase()] ?? 'Pending',
  })),
 };
}

export default function QualityInspectionPage() {
 const [searchQuery, setSearchQuery] = useState('');
 const [filterStatus, setFilterStatus] = useState<string>('all');
 const [filterType, setFilterType] = useState<string>('all');
 const [showAddModal, setShowAddModal] = useState(false);
 const [selectedInspection, setSelectedInspection] = useState<QualityInspection | null>(null);

 // Modal states
 const [showScheduleModal, setShowScheduleModal] = useState(false);
 const [showEditModal, setShowEditModal] = useState(false);
 const [showChecklistModal, setShowChecklistModal] = useState(false);
 const [showDefectModal, setShowDefectModal] = useState(false);
 const [showPhotosModal, setShowPhotosModal] = useState(false);
 const [showSignOffModal, setShowSignOffModal] = useState(false);
 const [showStatusModal, setShowStatusModal] = useState(false);
 const [showAssignModal, setShowAssignModal] = useState(false);
 const [showAddItemModal, setShowAddItemModal] = useState(false);
 const [showReportModal, setShowReportModal] = useState(false);
 const [showExportModal, setShowExportModal] = useState(false);
 const [showReInspectionModal, setShowReInspectionModal] = useState(false);
 const [showDetailsModal, setShowDetailsModal] = useState(false);
 const [showCorrectiveModal, setShowCorrectiveModal] = useState(false);
 const [showNextInspectionModal, setShowNextInspectionModal] = useState(false);

 const [mockInspections, setMockInspections] = useState<QualityInspection[]>([]);
 const [savingInspection, setSavingInspection] = useState(false);

 const reloadInspections = async () => {
  const rows = await projectManagementService.listQualityInspections();
  setMockInspections(Array.isArray(rows) ? rows.map(toInspection) : []);
 };

 useEffect(() => {
  reloadInspections().catch(() => setMockInspections([]));
 }, []);

 const stats = {
  totalInspections: mockInspections.length,
  passed: mockInspections.filter(i => i.overallStatus === 'Passed').length,
  failed: mockInspections.filter(i => i.overallStatus === 'Failed').length,
  conditionalPass: mockInspections.filter(i => i.overallStatus === 'Conditional Pass').length,
  pending: mockInspections.filter(i => i.overallStatus === 'Pending').length,
  totalDefects: mockInspections.reduce((sum, i) => sum + (Number(i.defects) || 0), 0),
  criticalDefects: mockInspections.reduce((sum, i) => sum + (Number(i.criticalDefects) || 0), 0),
 };

 const filteredInspections = mockInspections.filter((inspection) => {
  const matchesSearch =
   inspection.inspectionNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
   inspection.projectName.toLowerCase().includes(searchQuery.toLowerCase()) ||
   inspection.workPackage.toLowerCase().includes(searchQuery.toLowerCase());
  const matchesStatus = filterStatus === 'all' || inspection.overallStatus === filterStatus;
  const matchesType = filterType === 'all' || inspection.inspectionType === filterType;
  return matchesSearch && matchesStatus && matchesType;
 });


 const getStatusColor = (status: string) => {
  switch (status) {
   case 'Passed':
    return 'bg-green-100 text-green-800';
   case 'Failed':
    return 'bg-red-100 text-red-800';
   case 'Conditional Pass':
    return 'bg-yellow-100 text-yellow-800';
   case 'Pending':
    return 'bg-blue-100 text-blue-800';
   default:
    return 'bg-gray-100 text-gray-800';
  }
 };

 const getResultColor = (result: string) => {
  switch (result) {
   case 'Pass':
    return 'text-green-600';
   case 'Fail':
    return 'text-red-600';
   case 'NA':
    return 'text-gray-400';
   case 'Pending':
    return 'text-blue-600';
   default:
    return 'text-gray-600';
  }
 };

 const getResultIcon = (result: string) => {
  switch (result) {
   case 'Pass':
    return <CheckCircle className="h-4 w-4 text-green-600" />;
   case 'Fail':
    return <XCircle className="h-4 w-4 text-red-600" />;
   case 'Pending':
    return <AlertTriangle className="h-4 w-4 text-blue-600" />;
   default:
    return <span className="h-5 w-5 text-gray-400">N/A</span>;
  }
 };

 // Persist a create/update against the quality-inspection backend, then refresh.
 const saveInspection = async (data: any, close: () => void, mode: 'create' | 'update') => {
  setSavingInspection(true);
  try {
   if (mode === 'create') {
    const created = await projectManagementService.createQualityInspection(data);
    if (!created) throw new Error('Create failed');
   } else {
    if (!selectedInspection) { close(); return; }
    const updated = await projectManagementService.updateQualityInspection(String((selectedInspection as any).id), data);
    if (!updated) throw new Error('Update failed');
   }
   await reloadInspections();
   close();
   setSelectedInspection(null);
  } catch (err) {
   alert(err instanceof Error ? err.message : 'Failed to save inspection');
  } finally {
   setSavingInspection(false);
  }
 };

 // Handler functions for all modals
 const handleSchedule = (data: any) => saveInspection(data, () => setShowScheduleModal(false), 'create');
 const handleEdit = (data: any) => saveInspection(data, () => setShowEditModal(false), 'update');
 const handleUpdateChecklist = (data: any) => saveInspection({ checklist: data?.checklist ?? data }, () => setShowChecklistModal(false), 'update');
 const handleAddDefect = (data: any) => {
  const at = selectedInspection?.checklist?.find((c) => c.id === data.checkPoint)?.checkPoint;
  const text = [
   `${data.severity} ${data.defectType}: ${data.description}`,
   at && `Checkpoint: ${at}`,
   data.location && `Location: ${data.location}`,
   `To do: ${data.rectificationRequired}`,
   data.responsibleParty && `By: ${data.responsibleParty}`,
   data.targetDate && `Until: ${data.targetDate}`,
  ].filter(Boolean).join('. ');
  return saveInspection(
   {
    defects: (Number(selectedInspection?.defects) || 0) + 1,
    criticalDefects: (Number(selectedInspection?.criticalDefects) || 0) + (data.severity === 'Critical' ? 1 : 0),
    defectsList: [...(selectedInspection?.defectsList ?? []), text],
   },
   () => setShowDefectModal(false),
   'update',
  );
 };
 const handleSignOff = (data: { signOffBy: string; remarks: string }) => saveInspection(
  {
   signedOff: true,
   signOffBy: data.signOffBy.trim(),
   signOffDate: localDay(),
   ...(data.remarks.trim() ? { remarks: [selectedInspection?.remarks, data.remarks.trim()].filter(Boolean).join('\n') } : {}),
  },
  () => setShowSignOffModal(false),
  'update',
 );
 const handleUpdateStatus = (data: { status: string }) => saveInspection({ overallStatus: data.status }, () => setShowStatusModal(false), 'update');
 const handleAssignInspector = (data: { name: string; id: string }) => saveInspection({ inspectorName: data.name.trim(), inspectorId: data.id.trim() }, () => setShowAssignModal(false), 'update');
 const handleAddItem = (item: Record<string, string>) => saveInspection(
  { checklist: [...(selectedInspection?.checklist ?? []), { id: `cp-${Date.now()}`, ...item }] },
  () => setShowAddItemModal(false),
  'update',
 );
 /** A new inspection of the same work, with the same checkpoints still to be checked. */
 const handleScheduleReInspection = ({ date }: { date: string }) => {
  const original = selectedInspection;
  if (!original) return;
  return saveInspection(
   {
    projectId: original.projectId,
    projectName: original.projectName,
    inspectionType: original.inspectionType,
    phase: original.phase,
    workPackage: original.workPackage,
    inspectorName: original.inspectorName,
    inspectorId: original.inspectorId,
    inspectionDate: date,
    overallStatus: 'Pending',
    checklist: (original.checklist ?? []).map((c) => ({ ...c, result: 'Pending', remarks: '' })),
    reinspectionOf: original.inspectionNumber,
   },
   () => setShowReInspectionModal(false),
   'create',
  );
 };
 // Photos are stored as attachments of the inspection; the inspection
 // keeps the count.
 const handleUploadPhotos = async (data: { files: File[]; category: string }) => {
  if (!selectedInspection) return;
  const id = String((selectedInspection as any).id);
  try {
   for (const file of data.files) {
    await AttachmentsService.upload(data.category ? new File([file], `${data.category} - ${file.name}`, { type: file.type }) : file, QUALITY_INSPECTION_PHOTO_ENTITY, id);
   }
   const stored = await AttachmentsService.list(QUALITY_INSPECTION_PHOTO_ENTITY, id);
   await saveInspection({ photos: stored.length }, () => setShowPhotosModal(false), 'update');
  } catch (err) {
   alert(err instanceof Error ? err.message : 'Failed to upload the photos');
  }
 };
 const handleGenerateReport = (_data: any) => {
  const targets = selectedInspection ? [selectedInspection] : filteredInspections;
  targets.forEach((i) => downloadInspectionReport(i as any));
  setShowReportModal(false);
  setSelectedInspection(null);
 };
 const handleExport = (_data: any) => { exportToCsv('quality-inspections', filteredInspections as unknown as Record<string, unknown>[]); setShowExportModal(false); };
 /** Corrective action = an open site issue on the inspection's project (tracked until resolved). */
 const handleAddCorrective = async (data: { description: string; responsibleParty?: string; targetDate?: string }) => {
  if (!selectedInspection || !data?.description?.trim()) return;
  setSavingInspection(true);
  try {
   const r = await pmInspections.addCorrectiveAction(String((selectedInspection as any).id), {
    description: data.description.trim(),
    responsibleParty: data.responsibleParty || undefined,
    targetDate: data.targetDate || undefined,
   });
   await reloadInspections();
   setShowCorrectiveModal(false);
   setSelectedInspection(null);
   setPageNotice(`Corrective action raised as site issue ${r.issue.issueNumber}.`);
  } catch (err) {
   setPageNotice(apiErrorMessage(err, 'Could not raise the corrective action'));
  } finally {
   setSavingInspection(false);
  }
 };
 const handleScheduleNext = (data: { nextDate?: string }) => {
  if (!data?.nextDate) return;
  return saveInspection({ nextInspectionDate: data.nextDate }, () => setShowNextInspectionModal(false), 'update');
 };

 // New inspection form (Add Inspection modal)
 const [projects, setProjects] = useState<ProjectRef[]>([]);
 const [pageNotice, setPageNotice] = useState<string | null>(null);
 const [newInspection, setNewInspection] = useState({ projectId: '', inspectionDate: '', inspectionType: 'Pre-Installation', phase: '', workPackage: '', inspectorName: '', inspectorId: '' });
 useEffect(() => { listProjectRefs().then(setProjects).catch(() => setProjects([])); }, []);
 const createInspection = async () => {
  const project = projects.find((p) => p.id === newInspection.projectId);
  if (!project || !newInspection.inspectionDate) { setPageNotice('Choose a project and an inspection date.'); return; }
  setSavingInspection(true);
  try {
   await pmInspections.create({ ...newInspection, projectName: project.name, overallStatus: 'Pending', checklist: [] });
   await reloadInspections();
   setShowAddModal(false);
   setNewInspection({ projectId: '', inspectionDate: '', inspectionType: 'Pre-Installation', phase: '', workPackage: '', inspectorName: '', inspectorId: '' });
   setPageNotice('Inspection created.');
  } catch (err) {
   setPageNotice(apiErrorMessage(err, 'Could not create the inspection'));
  } finally {
   setSavingInspection(false);
  }
 };

 // Helper functions to open modals
 const openEditModal = (i: QualityInspection) => { setSelectedInspection(i); setShowEditModal(true); };
 const openChecklistModal = (i: QualityInspection) => { setSelectedInspection(i); setShowChecklistModal(true); };
 const openPhotosModal = (i: QualityInspection) => { setSelectedInspection(i); setShowPhotosModal(true); };
 const openSignOffModal = (i: QualityInspection) => { setSelectedInspection(i); setShowSignOffModal(true); };
 const openStatusModal = (i: QualityInspection) => { setSelectedInspection(i); setShowStatusModal(true); };
 const openAssignModal = (i: QualityInspection) => { setSelectedInspection(i); setShowAssignModal(true); };
 const openAddItemModal = (i: QualityInspection) => { setSelectedInspection(i); setShowAddItemModal(true); };
 const openReportModal = (i: QualityInspection) => { setSelectedInspection(i); setShowReportModal(true); };
 const openReInspectionModal = (i: QualityInspection) => { setSelectedInspection(i); setShowReInspectionModal(true); };
 const openCorrectiveModal = (i: QualityInspection) => { setSelectedInspection(i); setShowCorrectiveModal(true); };
 const openNextModal = (i: QualityInspection) => { setSelectedInspection(i); setShowNextInspectionModal(true); };

 return (
  <div className="p-3 space-y-2">
   {/* Header */}
   <div className="flex justify-between items-start">
    <div>
     <h1 className="text-xl font-semibold text-gray-900">Quality Inspection Checklist</h1>
     <p className="text-gray-600 mt-1">Project quality assurance and compliance tracking</p>
    </div>
    <div className="flex items-center space-x-3">
     <Button
      onClick={() => setShowReportModal(true)}
     >
      <FileText />
      <span>Generate Report</span>
     </Button>
     <Button
      onClick={() => setShowExportModal(true)}
     >
      <Download />
      <span>Export</span>
     </Button>
     <Button
      onClick={() => setShowAddModal(true)}
     >
      <Plus />
      <span>Schedule Inspection</span>
     </Button>
    </div>
   </div>

   {pageNotice && (
    <div className="bg-blue-50 border border-blue-200 text-blue-800 text-sm px-3 py-2 rounded-lg flex justify-between">
     <span>{pageNotice}</span>
     <button onClick={() => setPageNotice(null)} aria-label="Dismiss">✕</button>
    </div>
   )}

   {/* Statistics Cards */}
   <div className="grid grid-cols-1 md:grid-cols-7 gap-2">
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Total</p>
       <p className="text-xl font-semibold text-gray-900">{stats.totalInspections}</p>
      </div>
      <ClipboardCheck className="h-5 w-5 text-blue-600" />
     </div>
    </div>
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Passed</p>
       <p className="text-xl font-semibold text-green-600">{stats.passed}</p>
      </div>
      <CheckCircle className="h-5 w-5 text-green-600" />
     </div>
    </div>
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Failed</p>
       <p className="text-xl font-semibold text-red-600">{stats.failed}</p>
      </div>
      <XCircle className="h-5 w-5 text-red-600" />
     </div>
    </div>
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Conditional</p>
       <p className="text-xl font-semibold text-yellow-600">{stats.conditionalPass}</p>
      </div>
      <AlertTriangle className="h-5 w-5 text-yellow-600" />
     </div>
    </div>
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Pending</p>
       <p className="text-xl font-semibold text-blue-600">{stats.pending}</p>
      </div>
      <AlertTriangle className="h-5 w-5 text-blue-600" />
     </div>
    </div>
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Defects</p>
       <p className="text-xl font-semibold text-orange-600">{stats.totalDefects}</p>
      </div>
      <AlertTriangle className="h-5 w-5 text-orange-600" />
     </div>
    </div>
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Critical</p>
       <p className="text-xl font-semibold text-red-600">{stats.criticalDefects}</p>
      </div>
      <XCircle className="h-5 w-5 text-red-600" />
     </div>
    </div>
   </div>

   {/* Filters */}
   <div className="bg-white p-3 rounded-lg border border-gray-200">
    <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
     <div className="md:col-span-2">
      <label className="block text-sm font-medium text-gray-700 mb-1">Search</label>
      <input
       type="text"
       placeholder="Search by inspection number, project, work package..."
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
       <option value="Passed">Passed</option>
       <option value="Failed">Failed</option>
       <option value="Conditional Pass">Conditional Pass</option>
       <option value="Pending">Pending</option>
      </select>
     </div>
     <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
      <select
       value={filterType}
       onChange={(e) => setFilterType(e.target.value)}
       className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
      >
       <option value="all">All Types</option>
       <option value="Pre-Installation">Pre-Installation</option>
       <option value="During Installation">During Installation</option>
       <option value="Post-Installation">Post-Installation</option>
       <option value="Final Inspection">Final Inspection</option>
       <option value="Periodic">Periodic</option>
      </select>
     </div>
    </div>
   </div>

   {/* Inspections Table */}
   <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
    <div className="overflow-x-auto">
     <DataGrid search={false}>
      <thead>
       <tr>
        <th>
         Inspection Details
        </th>
        <th>
         Project / Phase
        </th>
        <th>
         Type
        </th>
        <th className="text-center">
         Checkpoints
        </th>
        <th className="text-center">
         Results
        </th>
        <th className="text-center">
         Defects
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
       {filteredInspections.map((inspection) => (
        <tr key={inspection.id}>
         <td>
          <div>
           <div className="font-medium text-gray-900">{inspection.inspectionNumber}</div>
           <div className="text-gray-600">{inspection.inspectorName}</div>
           <div className="text-xs text-gray-500">{inspection.inspectionDate}</div>
          </div>
         </td>
         <td>
          <div className="font-medium text-gray-900">{inspection.projectId}</div>
          <div className="text-gray-600">{inspection.projectName}</div>
          <div className="text-xs text-gray-500">{inspection.phase}</div>
         </td>
         <td>
          <div className="text-gray-900">{inspection.inspectionType}</div>
         </td>
         <td className="text-center">
          <div className="font-medium text-gray-900">{inspection.totalCheckPoints}</div>
          <div className="text-xs text-gray-500">checkpoints</div>
         </td>
         <td>
          <div className="flex justify-center space-x-2 text-xs">
           <span className="text-green-600 font-medium">✓ {inspection.passed}</span>
           <span className="text-red-600 font-medium">✗ {inspection.failed}</span>
           <span className="text-gray-400 font-medium">- {inspection.notApplicable}</span>
           {inspection.pending > 0 && (
            <span className="text-blue-600 font-medium">{inspection.pending}</span>
           )}
          </div>
         </td>
         <td className="text-center">
          <div className="font-medium text-gray-900">{inspection.defects}</div>
          {inspection.criticalDefects > 0 && (
           <div className="text-xs text-red-600 font-semibold">
            {inspection.criticalDefects} Critical
           </div>
          )}
         </td>
         <td>
          <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(inspection.overallStatus)}`}>
           {inspection.overallStatus}
          </span>
          {inspection.signedOff && (
           <div className="flex items-center mt-1 text-xs text-green-600">
            <CheckCircle className="h-3 w-3 mr-1" />
            Signed Off
           </div>
          )}
         </td>
         <td className="text-center">
          <button
           onClick={() => setSelectedInspection(inspection)}
           className="text-blue-600 hover:text-blue-800"
          >
           <Eye className="h-4 w-4" />
          </button>
         </td>
        </tr>
       ))}
      </tbody>
     </DataGrid>
    </div>

    {/* Pagination */}
   </div>

   {/* View Inspection Details Modal */}
   {selectedInspection && (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
     <div className="bg-white rounded-lg w-full max-w-5xl max-h-[90vh] overflow-y-auto">
      <div className="sticky top-0 bg-white border-b border-gray-200 px-3 py-2 flex justify-between items-center">
       <div>
        <h2 className="text-base font-semibold text-gray-900">{selectedInspection.inspectionNumber}</h2>
        <p className="text-sm text-gray-600">{selectedInspection.projectName} - {selectedInspection.phase}</p>
       </div>
       <button
        onClick={() => setSelectedInspection(null)}
        className="text-gray-400 hover:text-gray-600"
       >
        ✕
       </button>
      </div>

      <div className="p-3 space-y-2">
       {/* Inspection Summary */}
       <div className="grid grid-cols-4 gap-2">
        <div className="bg-gray-50 p-3 rounded-lg">
         <p className="text-sm text-gray-600">Inspector</p>
         <p className="font-medium text-gray-900">{selectedInspection.inspectorName}</p>
         <p className="text-xs text-gray-500">{selectedInspection.inspectorId}</p>
        </div>
        <div className="bg-gray-50 p-3 rounded-lg">
         <p className="text-sm text-gray-600">Date</p>
         <p className="font-medium text-gray-900">{selectedInspection.inspectionDate}</p>
        </div>
        <div className="bg-gray-50 p-3 rounded-lg">
         <p className="text-sm text-gray-600">Type</p>
         <p className="font-medium text-gray-900">{selectedInspection.inspectionType}</p>
        </div>
        <div className="bg-gray-50 p-3 rounded-lg">
         <p className="text-sm text-gray-600">Status</p>
         <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(selectedInspection.overallStatus)}`}>
          {selectedInspection.overallStatus}
         </span>
        </div>
       </div>

       {/* Checklist Items */}
       <div>
        <h3 className="text-sm font-semibold text-gray-900 mb-2">Inspection Checklist</h3>
        <div className="space-y-2">
         {selectedInspection.checklist.map((item, index) => (
          <div key={item.id} className="bg-gray-50 p-3 rounded-lg">
           <div className="flex items-start justify-between">
            <div className="flex-1">
             <div className="flex items-center space-x-2">
              <span className="text-sm font-medium text-gray-900">
               {index + 1}. {item.checkPoint}
              </span>
             </div>
             {item.criteria && (
              <p className="text-sm text-gray-600 mt-1">
               <span className="font-medium">Criteria:</span> {item.criteria}
              </p>
             )}
             {item.remarks && (
              <p className="text-sm text-gray-700 mt-1">
               <span className="font-medium">Remarks:</span> {item.remarks}
              </p>
             )}
            </div>
            <div className="flex items-center space-x-2 ml-4">
             {getResultIcon(item.result)}
             <span className={`font-semibold text-sm ${getResultColor(item.result)}`}>
              {item.result}
             </span>
            </div>
           </div>
          </div>
         ))}
        </div>
       </div>

       {/* Overall Remarks */}
       <div className="bg-yellow-50 border border-yellow-200 p-3 rounded-lg">
        <h3 className="text-sm font-semibold text-gray-900 mb-2">Overall Remarks</h3>
        <p className="text-sm text-gray-700">{selectedInspection.remarks}</p>
       </div>

       {/* Sign-off Status */}
       {selectedInspection.signedOff ? (
        <div className="bg-green-50 border border-green-200 p-3 rounded-lg">
         <div className="flex items-center space-x-2 text-green-800">
          <CheckCircle className="h-4 w-4" />
          <span className="font-semibold">Inspection Signed Off</span>
         </div>
         <p className="text-sm text-green-700 mt-1">
          Signed by: {selectedInspection.signOffBy} on {selectedInspection.signOffDate}
         </p>
        </div>
       ) : (
        <div className="bg-yellow-50 border border-yellow-200 p-3 rounded-lg">
         <div className="flex items-center space-x-2 text-yellow-800">
          <AlertTriangle className="h-4 w-4" />
          <span className="font-semibold">Awaiting Sign-off</span>
         </div>
         {selectedInspection.nextInspectionDate && (
          <p className="text-sm text-yellow-700 mt-1">
           Next inspection scheduled: {selectedInspection.nextInspectionDate}
          </p>
         )}
        </div>
       )}

       {/* Actions */}
       <div className="flex justify-end space-x-3 pt-3 border-t border-gray-200">
        <Button variant="outline" onClick={() => downloadInspectionReport(selectedInspection as any)}>
         <Download />
         <span>Download Report</span>
        </Button>
        <Button variant="outline" onClick={() => setShowPhotosModal(true)}>
         <Camera />
         <span>View Photos ({selectedInspection.photos})</span>
        </Button>
        <Button
         onClick={() => setSelectedInspection(null)}
        >
         Close
        </Button>
       </div>
      </div>
     </div>
    </div>
   )}

   {/* All Modals */}
   <ScheduleInspectionModal isOpen={showScheduleModal} onClose={() => setShowScheduleModal(false)} onSchedule={handleSchedule} />
   <EditInspectionModal key={`EditInspectionModal-${showEditModal}`} isOpen={showEditModal} onClose={() => { setShowEditModal(false); setSelectedInspection(null); }} onEdit={handleEdit} inspection={selectedInspection} />
   <UpdateChecklistModal key={`UpdateChecklistModal-${showChecklistModal}`} isOpen={showChecklistModal} onClose={() => { setShowChecklistModal(false); setSelectedInspection(null); }} onUpdate={handleUpdateChecklist} inspection={selectedInspection} />
   <AddDefectModal isOpen={showDefectModal} onClose={() => { setShowDefectModal(false); setSelectedInspection(null); }} onAdd={handleAddDefect} inspection={selectedInspection} />
   <UploadPhotosModal isOpen={showPhotosModal} onClose={() => { setShowPhotosModal(false); setSelectedInspection(null); }} onUpload={handleUploadPhotos} inspection={selectedInspection} />
   <SignOffModal isOpen={showSignOffModal} onClose={() => { setShowSignOffModal(false); setSelectedInspection(null); }} onSignOff={handleSignOff} inspection={selectedInspection} />
   <UpdateStatusModal key={`UpdateStatusModal-${showStatusModal}`} isOpen={showStatusModal} onClose={() => { setShowStatusModal(false); setSelectedInspection(null); }} onUpdate={handleUpdateStatus} inspection={selectedInspection} />
   <AssignInspectorModal isOpen={showAssignModal} onClose={() => { setShowAssignModal(false); setSelectedInspection(null); }} onAssign={handleAssignInspector} inspection={selectedInspection} />
   <AddChecklistItemModal isOpen={showAddItemModal} onClose={() => { setShowAddItemModal(false); setSelectedInspection(null); }} onAdd={handleAddItem} inspection={selectedInspection} />
   <GenerateReportModal isOpen={showReportModal} onClose={() => { setShowReportModal(false); setSelectedInspection(null); }} onGenerate={handleGenerateReport} inspection={selectedInspection} />
   <ExportDataModal isOpen={showExportModal} onClose={() => setShowExportModal(false)} onExport={handleExport} />
   <ScheduleReInspectionModal isOpen={showReInspectionModal} onClose={() => { setShowReInspectionModal(false); setSelectedInspection(null); }} onSchedule={handleScheduleReInspection} inspection={selectedInspection} />
   <ViewFullDetailsModal isOpen={showDetailsModal} onClose={() => { setShowDetailsModal(false); setSelectedInspection(null); }} inspection={selectedInspection} />
   <AddCorrectiveActionModal isOpen={showCorrectiveModal} onClose={() => { setShowCorrectiveModal(false); setSelectedInspection(null); }} onAdd={handleAddCorrective} inspection={selectedInspection} />
   <ScheduleNextInspectionModal isOpen={showNextInspectionModal} onClose={() => { setShowNextInspectionModal(false); setSelectedInspection(null); }} onSchedule={handleScheduleNext} inspection={selectedInspection} />

   {/* Add Inspection Modal */}
   {showAddModal && (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
     <div className="bg-white rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto">
      <div className="sticky top-0 bg-white border-b border-gray-200 px-3 py-2 flex justify-between items-center">
       <h2 className="text-base font-semibold text-gray-900">New Quality Inspection</h2>
       <button
        onClick={() => setShowAddModal(false)}
        className="text-gray-400 hover:text-gray-600"
       >
        ✕
       </button>
      </div>

      <div className="p-3">
       <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
         <label className="block text-sm font-medium text-gray-700 mb-1">Project</label>
         <select value={newInspection.projectId} onChange={(e) => setNewInspection({ ...newInspection, projectId: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
          <option value="">Select Project</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.projectCode ? `${p.projectCode} - ` : ''}{p.name}</option>)}
         </select>
        </div>
        <div>
         <label className="block text-sm font-medium text-gray-700 mb-1">Inspection Date</label>
         <input
          type="date"
          value={newInspection.inspectionDate} onChange={(e) => setNewInspection({ ...newInspection, inspectionDate: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
         />
        </div>
        <div>
         <label className="block text-sm font-medium text-gray-700 mb-1">Inspection Type</label>
         <select value={newInspection.inspectionType} onChange={(e) => setNewInspection({ ...newInspection, inspectionType: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
          <option>Pre-Installation</option>
          <option>During Installation</option>
          <option>Post-Installation</option>
          <option>Final Inspection</option>
          <option>Periodic</option>
         </select>
        </div>
        <div>
         <label className="block text-sm font-medium text-gray-700 mb-1">Phase</label>
         <input
          type="text"
          placeholder="e.g., Equipment Installation"
          value={newInspection.phase} onChange={(e) => setNewInspection({ ...newInspection, phase: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
         />
        </div>
        <div className="md:col-span-2">
         <label className="block text-sm font-medium text-gray-700 mb-1">Work Package</label>
         <input
          type="text"
          placeholder="e.g., WP-001 - Cooking Equipment"
          value={newInspection.workPackage} onChange={(e) => setNewInspection({ ...newInspection, workPackage: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
         />
        </div>
        <div>
         <label className="block text-sm font-medium text-gray-700 mb-1">Inspector Name</label>
         <input
          type="text"
          placeholder="QC engineer name"
          value={newInspection.inspectorName} onChange={(e) => setNewInspection({ ...newInspection, inspectorName: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
         />
        </div>
        <div>
         <label className="block text-sm font-medium text-gray-700 mb-1">Inspector ID</label>
         <input
          type="text"
          placeholder="e.g., EMP-QC-001"
          value={newInspection.inspectorId} onChange={(e) => setNewInspection({ ...newInspection, inspectorId: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
         />
        </div>
       </div>

       <div className="flex justify-end space-x-3 mt-3">
        <Button
         variant="outline"
         onClick={() => setShowAddModal(false)}
        >
         Cancel
        </Button>
        <Button onClick={createInspection} disabled={savingInspection}>
         Create Inspection
        </Button>
       </div>
      </div>
     </div>
    </div>
   )}
  </div>
 );
}
