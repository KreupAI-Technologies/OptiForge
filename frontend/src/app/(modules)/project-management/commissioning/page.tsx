'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { useNames } from '@/lib/names';
import { projectManagementService } from '@/services/ProjectManagementService';
import { exportToCsv } from '@/lib/export';
import { exportReport } from '@/lib/report-export';
import { AttachmentsService } from '@/services/attachments.service';
import { PlayCircle, CheckCircle, Clock, AlertCircle, Calendar, FileText, Users, Eye, Plus, Edit, Settings, ClipboardList, MessageSquare, Upload, RefreshCw, Award, UserPlus, Download, CalendarClock } from 'lucide-react';
import { ScheduleCommissioningModal, EditActivityModal, UpdateTestParametersModal, UpdateChecklistModal, AddObservationsModal, UploadDocumentsModal, COMMISSIONING_DOCUMENT_ENTITY, UpdateStatusModal, IssueCertificateModal, AssignEngineerModal, AddTestParameterModal, GenerateReportModal, ExportDataModal, RescheduleModal, AddDependenciesModal, ViewFullDetailsModal } from '@/components/project-management/CommissioningModals';

interface CommissioningActivity {
 id: string;
 activityNumber: string;
 projectId: string;
 projectName: string;
 equipmentSystem: string;
 systemCode: string;
 commissioningType: 'Pre-Commissioning' | 'Commissioning' | 'Performance Test' | 'Final Acceptance';
 scheduledDate: string;
 actualDate: string;
 duration: number;
 status: 'Scheduled' | 'In Progress' | 'Completed' | 'Failed' | 'Rescheduled';
 progress: number;
 engineer: string;
 clientRep: string;
 testParameters: TestParameter[];
 checklistItems: ChecklistItem[];
 totalChecks: number;
 passedChecks: number;
 failedChecks: number;
 observations: string;
 recommendations: string;
 certificateIssued: boolean;
 certificateNumber: string;
 nextActivity: string;
 dependencies: string[];
 attachments: number;
}

interface TestParameter {
 parameter: string;
 specification: string;
 actualValue: string;
 result: 'Pass' | 'Fail' | 'NA';
}

interface ChecklistItem {
 item: string;
 status: 'Complete' | 'Incomplete' | 'NA';
}

/**
 * Test parameters are stored as rows or as { name: { target, measured } }, and
 * checklist items as rows or plain names; the screen works with rows.
 */
function toCommissioningActivity(r: any) {
 const tests = r?.testParameters;
 const text = (v: unknown) => (v === null || v === undefined ? '' : String(v));
 return {
  ...r,
  testParameters: Array.isArray(tests)
   ? tests
   : Object.entries(tests && typeof tests === 'object' ? tests : {}).map(([name, v]) => {
     const t = (v && typeof v === 'object' ? v : { target: v }) as Record<string, unknown>;
     return {
      parameter: name.replace(/_/g, ' '),
      specification: text(t.limit ?? t.target ?? t.expected ?? t.min),
      actualValue: text(t.measured),
      result: 'NA',
     };
    }),
  checklistItems: (Array.isArray(r?.checklistItems) ? r.checklistItems : []).map((c: any) =>
   typeof c === 'string' ? { item: c, status: 'Incomplete' } : c,
  ),
 };
}

export default function CommissioningPage() {
 const nameOf = useNames();
 const [searchQuery, setSearchQuery] = useState('');
 const [filterStatus, setFilterStatus] = useState<string>('all');
 const [filterProject, setFilterProject] = useState<string>('all');
 const [selectedActivity, setSelectedActivity] = useState<CommissioningActivity | null>(null);
 const [showScheduleModal, setShowScheduleModal] = useState(false);
 const [showEditModal, setShowEditModal] = useState(false);
 const [showUpdateTestParametersModal, setShowUpdateTestParametersModal] = useState(false);
 const [showUpdateChecklistModal, setShowUpdateChecklistModal] = useState(false);
 const [showAddObservationsModal, setShowAddObservationsModal] = useState(false);
 const [showUploadDocumentsModal, setShowUploadDocumentsModal] = useState(false);
 const [showUpdateStatusModal, setShowUpdateStatusModal] = useState(false);
 const [showIssueCertificateModal, setShowIssueCertificateModal] = useState(false);
 const [showAssignEngineerModal, setShowAssignEngineerModal] = useState(false);
 const [showAddTestParameterModal, setShowAddTestParameterModal] = useState(false);
 const [showGenerateReportModal, setShowGenerateReportModal] = useState(false);
 const [showExportDataModal, setShowExportDataModal] = useState(false);
 const [showRescheduleModal, setShowRescheduleModal] = useState(false);
 const [showAddDependenciesModal, setShowAddDependenciesModal] = useState(false);
 const [showViewFullDetailsModal, setShowViewFullDetailsModal] = useState(false);

 const [loadedActivities, setLoadedActivities] = useState<CommissioningActivity[]>([]);
 const [submitting, setSubmitting] = useState(false);
 const loadActivities = async () => {
   const rows = await projectManagementService.listCommissioningActivities();
   if (Array.isArray(rows)) setLoadedActivities(rows.map(toCommissioningActivity) as unknown as CommissioningActivity[]);
 };
 useEffect(() => { loadActivities(); }, []);

 const runSave = async (
   fn: () => Promise<unknown>,
   onDone: () => void,
 ) => {
   setSubmitting(true);
   try {
     const result = await fn();
     if (result === null) throw new Error('Request failed');
     await loadActivities();
     onDone();
   } catch (err) {
     console.error('Commissioning save failed:', err);
     alert(err instanceof Error ? err.message : 'Failed to save. Please try again.');
   } finally {
     setSubmitting(false);
   }
 };

 const stats = {
  totalActivities: loadedActivities.length,
  completed: loadedActivities.filter(a => a.status === 'Completed').length,
  inProgress: loadedActivities.filter(a => a.status === 'In Progress').length,
  scheduled: loadedActivities.filter(a => a.status === 'Scheduled').length,
  failed: loadedActivities.filter(a => a.status === 'Failed').length,
  certificatesIssued: loadedActivities.filter(a => a.certificateIssued).length,
  avgProgress: (loadedActivities.reduce((sum, a) => sum + (Number(a.progress) || 0), 0) / (loadedActivities.length || 1)).toFixed(1),
 };

 const filteredActivities = loadedActivities.filter((activity) => {
  const matchesSearch =
   (activity.activityNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
   (activity.equipmentSystem ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
   (activity.projectName ?? '').toLowerCase().includes(searchQuery.toLowerCase());
  const matchesStatus = filterStatus === 'all' || activity.status === filterStatus;
  const matchesProject = filterProject === 'all' || activity.projectId === filterProject;
  return matchesSearch && matchesStatus && matchesProject;
 });


 const uniqueProjects = Array.from(new Set(loadedActivities.map(a => a.projectId)));

 const getStatusColor = (status: string) => {
  switch (status) {
   case 'Completed':
    return 'bg-green-100 text-green-800';
   case 'In Progress':
    return 'bg-blue-100 text-blue-800';
   case 'Scheduled':
    return 'bg-gray-100 text-gray-800';
   case 'Failed':
    return 'bg-red-100 text-red-800';
   case 'Rescheduled':
    return 'bg-yellow-100 text-yellow-800';
   default:
    return 'bg-gray-100 text-gray-800';
  }
 };

 const getTypeColor = (type: string) => {
  switch (type) {
   case 'Pre-Commissioning':
    return 'bg-purple-100 text-purple-800';
   case 'Commissioning':
    return 'bg-blue-100 text-blue-800';
   case 'Performance Test':
    return 'bg-orange-100 text-orange-800';
   case 'Final Acceptance':
    return 'bg-green-100 text-green-800';
   default:
    return 'bg-gray-100 text-gray-800';
  }
 };

 const updateSelected = (data: any) =>
   projectManagementService.updateCommissioningActivity(selectedActivity!.id, data);

 const handleSchedule = (data: any) => runSave(
   () => projectManagementService.createCommissioningActivity(data),
   () => setShowScheduleModal(false),
 );
 const handleEdit = (data: any) => runSave(
   () => updateSelected({ ...data, duration: Number(data.duration) || 0 }),
   () => { setShowEditModal(false); setSelectedActivity(null); },
 );
 const handleUpdateTestParameters = (data: any) => runSave(
   () => updateSelected({ testParameters: data.parameters }),
   () => { setShowUpdateTestParametersModal(false); setSelectedActivity(null); },
 );
 const handleUpdateChecklist = (data: any) => runSave(
   () => updateSelected({
    checklistItems: data.checklist,
    totalChecks: data.checklist.length,
    passedChecks: data.checklist.filter((c: ChecklistItem) => c.status === 'Complete').length,
   }),
   () => { setShowUpdateChecklistModal(false); setSelectedActivity(null); },
 );
 const handleAddObservations = (data: any) => runSave(
   () => updateSelected(data),
   () => { setShowAddObservationsModal(false); setSelectedActivity(null); },
 );
 // Documents are stored as attachments of the activity; the activity keeps the count.
 const handleUploadDocuments = (files: File[]) => {
   const activity = selectedActivity!;
   return runSave(
     async () => {
       for (const file of files) await AttachmentsService.upload(file, COMMISSIONING_DOCUMENT_ENTITY, activity.id);
       const stored = await AttachmentsService.list(COMMISSIONING_DOCUMENT_ENTITY, activity.id);
       return updateSelected({ attachments: stored.length });
     },
     () => { setShowUploadDocumentsModal(false); setSelectedActivity(null); },
   );
 };
 const handleUpdateStatus = (data: any) => runSave(
   () => updateSelected(data),
   () => { setShowUpdateStatusModal(false); setSelectedActivity(null); },
 );
 const handleIssueCertificate = (data: any) => runSave(
   () => updateSelected({
    certificateIssued: true,
    certificateNumber: data.certificateNumber,
    certificateIssuedBy: data.issuedBy,
    certificateIssueDate: data.issueDate,
   }),
   () => { setShowIssueCertificateModal(false); setSelectedActivity(null); },
 );
 const handleAssignEngineer = (data: any) => runSave(
   () => updateSelected({ engineer: data.name, engineerId: data.id }),
   () => { setShowAssignEngineerModal(false); setSelectedActivity(null); },
 );
 const handleAddTestParameter = (data: any) => runSave(
   () => updateSelected({ testParameters: [...(selectedActivity?.testParameters ?? []), data] }),
   () => { setShowAddTestParameterModal(false); setSelectedActivity(null); },
 );
 const handleGenerateReport = (options: { includeTests: boolean; includeChecklist: boolean; includeObservations: boolean }) => {
   const rows = filteredActivities;
   exportReport('Commissioning report', {
     activities: rows.map((a) => ({
       activity: a.activityNumber,
       project: a.projectName,
       equipment: a.equipmentSystem,
       type: a.commissioningType,
       scheduled: a.scheduledDate,
       status: a.status,
       progress: a.progress,
       engineer: a.engineer,
       ...(options.includeObservations ? { observations: a.observations, recommendations: a.recommendations } : {}),
     })),
     ...(options.includeTests
       ? { testParameters: rows.flatMap((a) => (a.testParameters ?? []).map((p) => ({ activity: a.activityNumber, ...p }))) }
       : {}),
     ...(options.includeChecklist
       ? { checklist: rows.flatMap((a) => (a.checklistItems ?? []).map((c) => ({ activity: a.activityNumber, ...c }))) }
       : {}),
   });
   setShowGenerateReportModal(false);
 };
 const handleExportData = (data: any) => { exportToCsv('commissioning-activities', filteredActivities as unknown as Record<string, unknown>[]); setShowExportDataModal(false); };
 const handleReschedule = (data: any) => runSave(
   () => updateSelected({ scheduledDate: data.newDate, rescheduleReason: data.reason, status: 'Rescheduled' }),
   () => { setShowRescheduleModal(false); setSelectedActivity(null); },
 );
 const handleAddDependencies = (data: any) => runSave(
   () => updateSelected({ dependencies: [...new Set([...(selectedActivity?.dependencies ?? []), data.dependency.trim()])] }),
   () => { setShowAddDependenciesModal(false); setSelectedActivity(null); },
 );
 const openEditModal = (a: CommissioningActivity) => { setSelectedActivity(a); setShowEditModal(true); };
 const openUpdateTestParametersModal = (a: CommissioningActivity) => { setSelectedActivity(a); setShowUpdateTestParametersModal(true); };
 const openUpdateChecklistModal = (a: CommissioningActivity) => { setSelectedActivity(a); setShowUpdateChecklistModal(true); };
 const openAddObservationsModal = (a: CommissioningActivity) => { setSelectedActivity(a); setShowAddObservationsModal(true); };
 const openUploadDocumentsModal = (a: CommissioningActivity) => { setSelectedActivity(a); setShowUploadDocumentsModal(true); };
 const openUpdateStatusModal = (a: CommissioningActivity) => { setSelectedActivity(a); setShowUpdateStatusModal(true); };
 const openIssueCertificateModal = (a: CommissioningActivity) => { setSelectedActivity(a); setShowIssueCertificateModal(true); };
 const openAssignEngineerModal = (a: CommissioningActivity) => { setSelectedActivity(a); setShowAssignEngineerModal(true); };
 const openAddTestParameterModal = (a: CommissioningActivity) => { setSelectedActivity(a); setShowAddTestParameterModal(true); };
 const openRescheduleModal = (a: CommissioningActivity) => { setSelectedActivity(a); setShowRescheduleModal(true); };
 const openViewFullDetailsModal = (a: CommissioningActivity) => { setSelectedActivity(a); setShowViewFullDetailsModal(true); };

 return (
  <div className="p-3 space-y-2">
   {/* Header */}
   <div className="flex justify-between items-center">
    <div>
     <h1 className="text-xl font-semibold text-gray-900">Commissioning Schedule</h1>
     <p className="text-gray-600 mt-1">Equipment and system commissioning tracking</p>
    </div>
    <div className="flex space-x-3">
     <Button variant="outline" onClick={() => setShowGenerateReportModal(true)}>
      <FileText />
      <span>Generate Report</span>
     </Button>
     <Button variant="outline" onClick={() => setShowExportDataModal(true)}>
      <Download />
      <span>Export Data</span>
     </Button>
     <Button onClick={() => setShowScheduleModal(true)}>
      <Plus />
      <span>Schedule Activity</span>
     </Button>
    </div>
   </div>

   {/* Statistics Cards */}
   <div className="grid grid-cols-1 md:grid-cols-7 gap-2">
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Total Activities</p>
       <p className="text-xl font-semibold text-gray-900">{stats.totalActivities}</p>
      </div>
      <PlayCircle className="h-5 w-5 text-blue-600" />
     </div>
    </div>
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Completed</p>
       <p className="text-xl font-semibold text-green-600">{stats.completed}</p>
      </div>
      <CheckCircle className="h-5 w-5 text-green-600" />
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
       <p className="text-sm text-gray-600">Scheduled</p>
       <p className="text-xl font-semibold text-gray-600">{stats.scheduled}</p>
      </div>
      <Calendar className="h-5 w-5 text-gray-600" />
     </div>
    </div>
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Failed</p>
       <p className="text-xl font-semibold text-red-600">{stats.failed}</p>
      </div>
      <AlertCircle className="h-5 w-5 text-red-600" />
     </div>
    </div>
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Certificates</p>
       <p className="text-xl font-semibold text-gray-900">{stats.certificatesIssued}</p>
      </div>
      <FileText className="h-5 w-5 text-purple-600" />
     </div>
    </div>
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Avg Progress</p>
       <p className="text-xl font-semibold text-gray-900">{stats.avgProgress}%</p>
      </div>
      <Users className="h-5 w-5 text-indigo-600" />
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
       placeholder="Search by activity, equipment, project..."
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
       <option value="Scheduled">Scheduled</option>
       <option value="In Progress">In Progress</option>
       <option value="Completed">Completed</option>
       <option value="Failed">Failed</option>
       <option value="Rescheduled">Rescheduled</option>
      </select>
     </div>
     <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">Project</label>
      <select
       value={filterProject}
       onChange={(e) => setFilterProject(e.target.value)}
       className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
      >
       <option value="all">All Projects</option>
       {uniqueProjects.map((project) => (
        <option key={project} value={project}>
         {nameOf(project)}
        </option>
       ))}
      </select>
     </div>
    </div>
   </div>

   {/* Commissioning Activities Table */}
   <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
    <div className="overflow-x-auto">
     <DataGrid search={false}>
      <thead>
       <tr>
        <th>
         Activity / System
        </th>
        <th>
         Project
        </th>
        <th>
         Type / Date
        </th>
        <th className="text-center">
         Progress
        </th>
        <th>
         Test Results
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
       {filteredActivities.map((activity) => (
        <tr key={activity.id}>
         <td>
          <div>
           <div className="font-medium text-gray-900">{activity.activityNumber}</div>
           <div className="text-gray-600">{activity.equipmentSystem}</div>
           <div className="text-xs text-gray-500">{activity.systemCode}</div>
          </div>
         </td>
         <td>
          <div className="text-gray-900">{nameOf(activity.projectId)}</div>
          <div className="text-xs text-gray-500">{activity.projectName}</div>
         </td>
         <td>
          <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium mb-1 ${getTypeColor(activity.commissioningType)}`}>
           {activity.commissioningType}
          </span>
          <div className="text-xs text-gray-500">
           <div>Scheduled: {activity.scheduledDate}</div>
           {activity.actualDate && <div className="text-blue-600">Actual: {activity.actualDate}</div>}
          </div>
         </td>
         <td>
          <div className="flex flex-col items-center">
           <div className="w-full bg-gray-200 rounded-full h-2 mb-1">
            <div
             className={`h-2 rounded-full ${
              activity.status === 'Completed' ? 'bg-green-600' :
              activity.status === 'Failed' ? 'bg-red-600' :
              activity.status === 'In Progress' ? 'bg-blue-600' :
              'bg-gray-400'
             }`}
             style={{ width: `${activity.progress}%` }}
            ></div>
           </div>
           <span className="text-xs font-semibold text-gray-900">{activity.progress}%</span>
          </div>
         </td>
         <td>
          <div className="text-xs">
           <div className="text-green-600">✓ Passed: {activity.passedChecks}</div>
           <div className="text-red-600">✗ Failed: {activity.failedChecks}</div>
           <div className="text-gray-500">Total: {activity.totalChecks}</div>
          </div>
         </td>
         <td>
          <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(activity.status)}`}>
           {activity.status}
          </span>
          {activity.certificateIssued && (
           <div className="text-xs text-green-600 mt-1 flex items-center">
            <FileText className="h-3 w-3 mr-1" />
            {activity.certificateNumber}
           </div>
          )}
         </td>
         <td>
          <div className="flex items-center justify-center space-x-1">
           <Button variant="ghost" size="icon" onClick={() => openViewFullDetailsModal(activity)} className="h-7 w-7" title="View Details"><Eye /></Button>
           <Button variant="ghost" size="icon" onClick={() => openEditModal(activity)} className="h-7 w-7" title="Edit"><Edit /></Button>
           <Button variant="ghost" size="icon" onClick={() => openUpdateTestParametersModal(activity)} className="h-7 w-7" title="Test Parameters"><Settings /></Button>
           <Button variant="ghost" size="icon" onClick={() => openUpdateChecklistModal(activity)} className="h-7 w-7" title="Checklist"><ClipboardList /></Button>
           <Button variant="ghost" size="icon" onClick={() => openAddObservationsModal(activity)} className="h-7 w-7" title="Observations"><MessageSquare /></Button>
           <Button variant="ghost" size="icon" onClick={() => openUploadDocumentsModal(activity)} className="h-7 w-7" title="Upload Documents"><Upload /></Button>
           <Button variant="ghost" size="icon" onClick={() => openUpdateStatusModal(activity)} className="h-7 w-7" title="Update Status"><RefreshCw /></Button>
           <Button variant="ghost" size="icon" onClick={() => openIssueCertificateModal(activity)} className="h-7 w-7" title="Issue Certificate"><Award /></Button>
           <Button variant="ghost" size="icon" onClick={() => openAssignEngineerModal(activity)} className="h-7 w-7" title="Assign Engineer"><UserPlus /></Button>
           <Button variant="ghost" size="icon" onClick={() => openRescheduleModal(activity)} className="text-red-700 h-7 w-7" title="Reschedule"><CalendarClock /></Button>
          </div>
         </td>
        </tr>
       ))}
      </tbody>
     </DataGrid>
    </div>

    {/* Pagination */}
   </div>

   <ScheduleCommissioningModal isOpen={showScheduleModal} onClose={() => setShowScheduleModal(false)} onSchedule={handleSchedule} />
   <EditActivityModal key={`EditActivityModal-${showEditModal}`} isOpen={showEditModal} onClose={() => { setShowEditModal(false); setSelectedActivity(null); }} onEdit={handleEdit} activity={selectedActivity} />
   <UpdateTestParametersModal key={`UpdateTestParametersModal-${showUpdateTestParametersModal}`} isOpen={showUpdateTestParametersModal} onClose={() => { setShowUpdateTestParametersModal(false); setSelectedActivity(null); }} onUpdate={handleUpdateTestParameters} activity={selectedActivity} />
   <UpdateChecklistModal key={`UpdateChecklistModal-${showUpdateChecklistModal}`} isOpen={showUpdateChecklistModal} onClose={() => { setShowUpdateChecklistModal(false); setSelectedActivity(null); }} onUpdate={handleUpdateChecklist} activity={selectedActivity} />
   <AddObservationsModal key={`AddObservationsModal-${showAddObservationsModal}`} isOpen={showAddObservationsModal} onClose={() => { setShowAddObservationsModal(false); setSelectedActivity(null); }} onAdd={handleAddObservations} activity={selectedActivity} />
   <UploadDocumentsModal isOpen={showUploadDocumentsModal} onClose={() => { setShowUploadDocumentsModal(false); setSelectedActivity(null); }} onUpload={handleUploadDocuments} activity={selectedActivity} />
   <UpdateStatusModal key={`UpdateStatusModal-${showUpdateStatusModal}`} isOpen={showUpdateStatusModal} onClose={() => { setShowUpdateStatusModal(false); setSelectedActivity(null); }} onUpdate={handleUpdateStatus} activity={selectedActivity} />
   <IssueCertificateModal isOpen={showIssueCertificateModal} onClose={() => { setShowIssueCertificateModal(false); setSelectedActivity(null); }} onIssue={handleIssueCertificate} activity={selectedActivity} />
   <AssignEngineerModal isOpen={showAssignEngineerModal} onClose={() => { setShowAssignEngineerModal(false); setSelectedActivity(null); }} onAssign={handleAssignEngineer} activity={selectedActivity} />
   <AddTestParameterModal isOpen={showAddTestParameterModal} onClose={() => { setShowAddTestParameterModal(false); setSelectedActivity(null); }} onAdd={handleAddTestParameter} activity={selectedActivity} />
   <GenerateReportModal isOpen={showGenerateReportModal} onClose={() => setShowGenerateReportModal(false)} onGenerate={handleGenerateReport} />
   <ExportDataModal isOpen={showExportDataModal} onClose={() => setShowExportDataModal(false)} onExport={handleExportData} />
   <RescheduleModal isOpen={showRescheduleModal} onClose={() => { setShowRescheduleModal(false); setSelectedActivity(null); }} onReschedule={handleReschedule} activity={selectedActivity} />
   <AddDependenciesModal isOpen={showAddDependenciesModal} onClose={() => { setShowAddDependenciesModal(false); setSelectedActivity(null); }} onAdd={handleAddDependencies} activity={selectedActivity} />
   <ViewFullDetailsModal isOpen={showViewFullDetailsModal} onClose={() => { setShowViewFullDetailsModal(false); setSelectedActivity(null); }} activity={selectedActivity} />
  </div>
 );
}
