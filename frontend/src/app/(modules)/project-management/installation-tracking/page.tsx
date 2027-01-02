'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { projectManagementService } from '@/services/ProjectManagementService';
import { exportToCsv } from '@/lib/export';
import { localDay } from '@/lib/local-day';
import { Wrench, CheckCircle, Clock, AlertTriangle, TrendingUp, Calendar, Users, Eye, Plus, Edit, Upload, Package, Link, FileText, Download } from 'lucide-react';
import { AttachmentsService } from '@/services/attachments.service';
import {
 INSTALLATION_PHOTO_ENTITY,
 AddInstallationActivityModal,
 EditInstallationActivityModal,
 UpdateProgressModal,
 UploadPhotosModal,
 MarkSafetyChecklistModal,
 MarkQualityCheckpointModal,
 ReportIssueModal,
 UpdateStatusModal,
 AssignTeamModal,
 ScheduleActivityModal,
 UpdateMaterialsModal,
 AddDependenciesModal,
 GenerateReportModal,
 ExportDataModal,
 ViewFullDetailsModal,
} from '@/components/project-management/InstallationTrackingModals';

interface InstallationActivity {
 id: string;
 activityNumber: string;
 projectId: string;
 projectName: string;
 equipmentItem: string;
 equipmentCode: string;
 location: string;
 zone: string;
 installationType: 'New Installation' | 'Replacement' | 'Modification' | 'Upgrade';
 plannedStartDate: string;
 plannedEndDate: string;
 actualStartDate: string;
 actualEndDate: string;
 status: 'Not Started' | 'In Progress' | 'Completed' | 'On Hold' | 'Delayed';
 progress: number;
 assignedTeam: string;
 teamSize: number;
 supervisor: string;
 dependencies: string[];
 prerequisitesCompleted: boolean;
 materialAvailability: 'Available' | 'Partial' | 'Not Available';
 toolsRequired: string[];
 safetyChecklist: boolean;
 qualityCheckpoint: boolean;
 photos: number;
 remarks: string;
 issues: string[];
 delayReason: string;
}

export default function InstallationTrackingPage() {
 const [searchQuery, setSearchQuery] = useState('');
 const [filterStatus, setFilterStatus] = useState<string>('all');
 const [filterProject, setFilterProject] = useState<string>('all');
 const [selectedActivity, setSelectedActivity] = useState<InstallationActivity | null>(null);

 // Modal states
 const [showAddModal, setShowAddModal] = useState(false);
 const [showEditModal, setShowEditModal] = useState(false);
 const [showProgressModal, setShowProgressModal] = useState(false);
 const [showPhotosModal, setShowPhotosModal] = useState(false);
 const [showSafetyModal, setShowSafetyModal] = useState(false);
 const [showQualityModal, setShowQualityModal] = useState(false);
 const [showIssueModal, setShowIssueModal] = useState(false);
 const [showStatusModal, setShowStatusModal] = useState(false);
 const [showTeamModal, setShowTeamModal] = useState(false);
 const [showScheduleModal, setShowScheduleModal] = useState(false);
 const [showMaterialsModal, setShowMaterialsModal] = useState(false);
 const [showDependenciesModal, setShowDependenciesModal] = useState(false);
 const [showReportModal, setShowReportModal] = useState(false);
 const [showExportModal, setShowExportModal] = useState(false);
 const [showDetailsModal, setShowDetailsModal] = useState(false);

 const [loadedActivities, setLoadedActivities] = useState<InstallationActivity[]>([]);
 const [submitting, setSubmitting] = useState(false);
 const [loadError, setLoadError] = useState<string | null>(null);

 const loadActivities = () => {
  setLoadError(null);
  projectManagementService.listInstallationActivities()
   .then((rows) => { if (Array.isArray(rows)) setLoadedActivities(rows as unknown as InstallationActivity[]); })
   .catch(() => setLoadError('Failed to load installation activities.'));
 };

 useEffect(() => { loadActivities(); }, []);

 const runSave = async (fn: () => Promise<unknown>, onDone: () => void) => {
  setSubmitting(true);
  try {
   const result = await fn();
   if (result === null) throw new Error('Request failed');
   loadActivities();
   onDone();
  } catch (err) {
   alert(err instanceof Error ? err.message : 'Failed to save. Please try again.');
  } finally {
   setSubmitting(false);
  }
 };

 const stats = {
  totalActivities: loadedActivities.length,
  completed: loadedActivities.filter(a => a.status === 'Completed').length,
  inProgress: loadedActivities.filter(a => a.status === 'In Progress').length,
  notStarted: loadedActivities.filter(a => a.status === 'Not Started').length,
  delayed: loadedActivities.filter(a => a.status === 'Delayed').length,
  onHold: loadedActivities.filter(a => a.status === 'On Hold').length,
  avgProgress: (loadedActivities.reduce((sum, a) => sum + (Number(a.progress) || 0), 0) / (loadedActivities.length || 1)).toFixed(1),
 };

 const filteredActivities = loadedActivities.filter((activity) => {
  const matchesSearch =
   (activity.activityNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
   (activity.equipmentItem ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
   (activity.projectName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
   (activity.location ?? '').toLowerCase().includes(searchQuery.toLowerCase());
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
   case 'Not Started':
    return 'bg-gray-100 text-gray-800';
   case 'Delayed':
    return 'bg-red-100 text-red-800';
   case 'On Hold':
    return 'bg-yellow-100 text-yellow-800';
   default:
    return 'bg-gray-100 text-gray-800';
  }
 };

 const getStatusIcon = (status: string) => {
  switch (status) {
   case 'Completed':
    return <CheckCircle className="h-4 w-4 text-green-600" />;
   case 'In Progress':
    return <Clock className="h-4 w-4 text-blue-600" />;
   case 'Delayed':
    return <AlertTriangle className="h-4 w-4 text-red-600" />;
   case 'On Hold':
    return <AlertTriangle className="h-4 w-4 text-yellow-600" />;
   default:
    return <Clock className="h-4 w-4 text-gray-600" />;
  }
 };

 // Handler functions
 const updateSelected = (data: any) =>
  projectManagementService.updateInstallationActivity(selectedActivity!.id, data);

 /** A remark typed in a dialog is added to the activity's remarks; an empty one leaves them alone. */
 const withRemarks = ({ remarks, ...data }: any) =>
  remarks?.trim() ? { ...data, remarks: [selectedActivity?.remarks, remarks.trim()].filter(Boolean).join('\n') } : data;

 const handleAddActivity = (data: any) => runSave(
  () => projectManagementService.createInstallationActivity({
    ...data,
    toolsRequired: String(data.toolsRequired ?? '').split(',').map((t) => t.trim()).filter(Boolean),
   }),
  () => setShowAddModal(false),
 );

 const handleEditActivity = (data: any) => runSave(
  () => updateSelected(data),
  () => { setShowEditModal(false); setSelectedActivity(null); },
 );

 const handleUpdateProgress = (data: any) => runSave(
  () => updateSelected(withRemarks({ ...data, progress: Number(data.progress) || 0 })),
  () => { setShowProgressModal(false); setSelectedActivity(null); },
 );

 // Photos are stored as attachments of the activity; the activity keeps the count.
 const handleUploadPhotos = (files: FileList) => {
  const activity = selectedActivity!;
  return runSave(
   async () => {
    for (const file of Array.from(files)) {
     await AttachmentsService.upload(file, INSTALLATION_PHOTO_ENTITY, activity.id);
    }
    const stored = await AttachmentsService.list(INSTALLATION_PHOTO_ENTITY, activity.id);
    return updateSelected({ photos: stored.length });
   },
   () => { setShowPhotosModal(false); setSelectedActivity(null); },
  );
 };

 const handleMarkSafety = (data: any) => runSave(
  () => updateSelected({
   safetyChecklist: data.checklistItems.every((i: { checked: boolean }) => i.checked),
   safetyItems: data.checklistItems.filter((i: { checked: boolean }) => i.checked).map((i: { item: string }) => i.item),
   safetyInspector: data.inspector,
   safetyRemarks: data.remarks,
  }),
  () => { setShowSafetyModal(false); setSelectedActivity(null); },
 );

 const handleMarkQuality = (data: any) => runSave(
  () => updateSelected({
   qualityCheckpoint: data.result === 'Passed',
   qualityInspector: data.inspector,
   qualityResult: data.result,
   qualityMeasurements: data.measurements,
   qualityDefects: data.defects,
   correctionDetails: data.correctionRequired ? data.correctionDetails : null,
   qualityRemarks: data.remarks,
  }),
  () => { setShowQualityModal(false); setSelectedActivity(null); },
 );

 /** The issue goes to the project's site issues, and is listed on the activity. */
 const handleReportIssue = (data: any) => {
  const activity = selectedActivity!;
  return runSave(
   async () => {
    await projectManagementService.createSiteIssue({
     projectId: activity.projectId,
     projectName: activity.projectName,
     issueTitle: `${activity.equipmentItem}: ${data.description}`.slice(0, 120),
     issueType: data.issueType,
     severity: data.severity,
     location: [activity.location, activity.zone].filter(Boolean).join(', '),
     description: data.description,
     impactOnWork: data.impact,
     proposedSolution: data.suggestedAction,
     reportedBy: data.reportedBy,
     reportedDate: localDay(),
     status: 'Open',
    } as any);
    return updateSelected({ issues: [...(activity.issues ?? []), `${data.severity}: ${data.description}`] });
   },
   () => { setShowIssueModal(false); setSelectedActivity(null); },
  );
 };

 const handleUpdateStatus = (data: any) => runSave(
  () => updateSelected(withRemarks({
   status: data.status,
   remarks: data.remarks,
   ...(data.reason?.trim() ? (data.status === 'Delayed' ? { delayReason: data.reason } : { statusReason: data.reason }) : {}),
  })),
  () => { setShowStatusModal(false); setSelectedActivity(null); },
 );

 const handleAssignTeam = (data: any) => runSave(
  () => updateSelected({ ...data, teamSize: Number(data.teamSize) || 0 }),
  () => { setShowTeamModal(false); setSelectedActivity(null); },
 );

 const handleScheduleActivity = (data: any) => runSave(
  () => updateSelected(withRemarks(data)),
  () => { setShowScheduleModal(false); setSelectedActivity(null); },
 );

 const handleUpdateMaterials = (data: any) => runSave(
  () => updateSelected((({ supplier, ...rest }) => withRemarks({ ...rest, materialSupplier: supplier }))(data)),
  () => { setShowMaterialsModal(false); setSelectedActivity(null); },
 );

 const handleAddDependencies = (data: any) => runSave(
  () => updateSelected(withRemarks(data)),
  () => { setShowDependenciesModal(false); setSelectedActivity(null); },
 );

 const handleGenerateReport = (_data: any) => {
  exportToCsv('installation-report', filteredActivities as unknown as Record<string, unknown>[]);
  setShowReportModal(false);
 };

 const handleExportData = (_data: any) => {
  exportToCsv('installation-tracking', filteredActivities as unknown as Record<string, unknown>[]);
  setShowExportModal(false);
 };

 const openEditModal = (activity: InstallationActivity) => {
  setSelectedActivity(activity);
  setShowEditModal(true);
 };

 const openProgressModal = (activity: InstallationActivity) => {
  setSelectedActivity(activity);
  setShowProgressModal(true);
 };

 const openPhotosModal = (activity: InstallationActivity) => {
  setSelectedActivity(activity);
  setShowPhotosModal(true);
 };

 const openSafetyModal = (activity: InstallationActivity) => {
  setSelectedActivity(activity);
  setShowSafetyModal(true);
 };

 const openQualityModal = (activity: InstallationActivity) => {
  setSelectedActivity(activity);
  setShowQualityModal(true);
 };

 const openIssueModal = (activity: InstallationActivity) => {
  setSelectedActivity(activity);
  setShowIssueModal(true);
 };

 const openStatusModal = (activity: InstallationActivity) => {
  setSelectedActivity(activity);
  setShowStatusModal(true);
 };

 const openTeamModal = (activity: InstallationActivity) => {
  setSelectedActivity(activity);
  setShowTeamModal(true);
 };

 const openScheduleModal = (activity: InstallationActivity) => {
  setSelectedActivity(activity);
  setShowScheduleModal(true);
 };

 const openMaterialsModal = (activity: InstallationActivity) => {
  setSelectedActivity(activity);
  setShowMaterialsModal(true);
 };

 const openDependenciesModal = (activity: InstallationActivity) => {
  setSelectedActivity(activity);
  setShowDependenciesModal(true);
 };

 const openDetailsModal = (activity: InstallationActivity) => {
  setSelectedActivity(activity);
  setShowDetailsModal(true);
 };

 return (
  <div className="p-3 space-y-2">
   {/* Header */}
   <div className="flex justify-between items-center">
    <div>
     <h1 className="text-xl font-semibold text-gray-900">Installation Tracking</h1>
     <p className="text-gray-600 mt-1">Real-time equipment installation progress monitoring</p>
    </div>
    <div className="flex flex-wrap gap-3">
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
      <span>Add Activity</span>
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
      <Wrench className="h-5 w-5 text-blue-600" />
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
       <p className="text-sm text-gray-600">Not Started</p>
       <p className="text-xl font-semibold text-gray-600">{stats.notStarted}</p>
      </div>
      <Calendar className="h-5 w-5 text-gray-600" />
     </div>
    </div>
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Delayed</p>
       <p className="text-xl font-semibold text-red-600">{stats.delayed}</p>
      </div>
      <AlertTriangle className="h-5 w-5 text-red-600" />
     </div>
    </div>
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">On Hold</p>
       <p className="text-xl font-semibold text-yellow-600">{stats.onHold}</p>
      </div>
      <AlertTriangle className="h-5 w-5 text-yellow-600" />
     </div>
    </div>
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Avg Progress</p>
       <p className="text-xl font-semibold text-gray-900">{stats.avgProgress}%</p>
      </div>
      <TrendingUp className="h-5 w-5 text-purple-600" />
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
       placeholder="Search by activity, equipment, project, location..."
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
       <option value="Not Started">Not Started</option>
       <option value="In Progress">In Progress</option>
       <option value="Completed">Completed</option>
       <option value="Delayed">Delayed</option>
       <option value="On Hold">On Hold</option>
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
         {project}
        </option>
       ))}
      </select>
     </div>
    </div>
   </div>

   {/* Installation Activities Table */}
   <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
    <div className="overflow-x-auto">
     <DataGrid search={false} emptyText={null}>
      <thead>
       <tr>
        <th>
         Activity / Equipment
        </th>
        <th>
         Project / Location
        </th>
        <th>
         Timeline
        </th>
        <th className="text-center">
         Progress
        </th>
        <th>
         Team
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
           <div className="text-gray-600">{activity.equipmentItem}</div>
           <div className="text-xs text-gray-500">{activity.equipmentCode}</div>
          </div>
         </td>
         <td>
          <div className="text-gray-900">{activity.projectId}</div>
          <div className="text-xs text-gray-600">{activity.projectName}</div>
          <div className="text-xs text-gray-500">{activity.location}</div>
         </td>
         <td>
          <div className="text-xs text-gray-600">
           <div>Plan: {activity.plannedStartDate} to {activity.plannedEndDate}</div>
           {activity.actualStartDate && (
            <div className="text-blue-600">Actual: {activity.actualStartDate} {activity.actualEndDate ? `to ${activity.actualEndDate}` : '(ongoing)'}</div>
           )}
          </div>
         </td>
         <td>
          <div className="flex flex-col items-center">
           <div className="w-full bg-gray-200 rounded-full h-2 mb-1">
            <div
             className={`h-2 rounded-full ${
              activity.status === 'Completed' ? 'bg-green-600' :
              activity.status === 'Delayed' ? 'bg-red-600' :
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
          <div className="text-gray-900">{activity.assignedTeam}</div>
          <div className="text-xs text-gray-500">{activity.supervisor}</div>
          <div className="flex items-center text-xs text-gray-500">
           <Users className="h-3 w-3 mr-1" />
           {activity.teamSize} members
          </div>
         </td>
         <td>
          <div className="flex items-center space-x-2">
           {getStatusIcon(activity.status)}
           <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(activity.status)}`}>
            {activity.status}
           </span>
          </div>
          {(activity.issues ?? []).length > 0 && (
           <div className="text-xs text-red-600 mt-1">
            {(activity.issues ?? []).length} issue(s)
           </div>
          )}
         </td>
         <td>
          <div className="flex flex-col gap-1">
           <div className="flex items-center justify-center gap-1">
            <Button
             variant="ghost"
             size="icon"
             onClick={() => openDetailsModal(activity)}
             className="h-7 w-7"
             title="View Details"
            >
             <Eye />
            </Button>
            <Button
             variant="ghost"
             size="icon"
             onClick={() => openEditModal(activity)}
             className="h-7 w-7"
             title="Edit Activity"
            >
             <Edit />
            </Button>
            <Button
             variant="ghost"
             size="icon"
             onClick={() => openProgressModal(activity)}
             className="h-7 w-7"
             title="Update Progress"
            >
             <TrendingUp />
            </Button>
            <Button
             variant="ghost"
             size="icon"
             onClick={() => openPhotosModal(activity)}
             className="h-7 w-7"
             title="Upload Photos"
            >
             <Upload />
            </Button>
           </div>
           <div className="flex items-center justify-center gap-1">
            <Button
             variant="ghost"
             size="icon"
             onClick={() => openSafetyModal(activity)}
             className="h-7 w-7"
             title="Safety Checklist"
            >
             <CheckCircle />
            </Button>
            <Button
             variant="ghost"
             size="icon"
             onClick={() => openQualityModal(activity)}
             className="h-7 w-7"
             title="Quality Check"
            >
             <CheckCircle />
            </Button>
            <Button
             variant="ghost"
             size="icon"
             onClick={() => openIssueModal(activity)}
             className="text-red-700 h-7 w-7"
             title="Report Issue"
            >
             <AlertTriangle />
            </Button>
            <Button
             variant="ghost"
             size="icon"
             onClick={() => openStatusModal(activity)}
             className="h-7 w-7"
             title="Update Status"
            >
             <AlertTriangle />
            </Button>
           </div>
           <div className="flex items-center justify-center gap-1">
            <Button
             variant="ghost"
             size="icon"
             onClick={() => openTeamModal(activity)}
             className="h-7 w-7"
             title="Assign Team"
            >
             <Users />
            </Button>
            <Button
             variant="ghost"
             size="icon"
             onClick={() => openScheduleModal(activity)}
             className="h-7 w-7"
             title="Schedule"
            >
             <Calendar />
            </Button>
            <Button
             variant="ghost"
             size="icon"
             onClick={() => openMaterialsModal(activity)}
             className="h-7 w-7"
             title="Materials"
            >
             <Package />
            </Button>
            <Button
             variant="ghost"
             size="icon"
             onClick={() => openDependenciesModal(activity)}
             className="h-7 w-7"
             title="Dependencies"
            >
             <Link />
            </Button>
           </div>
          </div>
         </td>
        </tr>
       ))}
      </tbody>
     </DataGrid>
    </div>

    {/* Pagination */}
   </div>

   {/* Modals */}
   <AddInstallationActivityModal
    isOpen={showAddModal}
    onClose={() => setShowAddModal(false)}
    onAdd={handleAddActivity}
   />

   {selectedActivity && (
    <>
     <EditInstallationActivityModal
      isOpen={showEditModal}
      onClose={() => {
       setShowEditModal(false);
       setSelectedActivity(null);
      }}
      onEdit={handleEditActivity}
      activity={selectedActivity}
     />

     <UpdateProgressModal
      isOpen={showProgressModal}
      onClose={() => {
       setShowProgressModal(false);
       setSelectedActivity(null);
      }}
      onUpdate={handleUpdateProgress}
      activity={selectedActivity}
     />

     <UploadPhotosModal
      isOpen={showPhotosModal}
      onClose={() => {
       setShowPhotosModal(false);
       setSelectedActivity(null);
      }}
      onUpload={handleUploadPhotos}
      activity={selectedActivity}
     />

     <MarkSafetyChecklistModal
      isOpen={showSafetyModal}
      onClose={() => {
       setShowSafetyModal(false);
       setSelectedActivity(null);
      }}
      onMark={handleMarkSafety}
      activity={selectedActivity}
     />

     <MarkQualityCheckpointModal
      isOpen={showQualityModal}
      onClose={() => {
       setShowQualityModal(false);
       setSelectedActivity(null);
      }}
      onMark={handleMarkQuality}
      activity={selectedActivity}
     />

     <ReportIssueModal
      isOpen={showIssueModal}
      onClose={() => {
       setShowIssueModal(false);
       setSelectedActivity(null);
      }}
      onReport={handleReportIssue}
      activity={selectedActivity}
     />

     <UpdateStatusModal
      isOpen={showStatusModal}
      onClose={() => {
       setShowStatusModal(false);
       setSelectedActivity(null);
      }}
      onUpdate={handleUpdateStatus}
      activity={selectedActivity}
     />

     <AssignTeamModal
      isOpen={showTeamModal}
      onClose={() => {
       setShowTeamModal(false);
       setSelectedActivity(null);
      }}
      onAssign={handleAssignTeam}
      activity={selectedActivity}
     />

     <ScheduleActivityModal
      isOpen={showScheduleModal}
      onClose={() => {
       setShowScheduleModal(false);
       setSelectedActivity(null);
      }}
      onSchedule={handleScheduleActivity}
      activity={selectedActivity}
     />

     <UpdateMaterialsModal
      isOpen={showMaterialsModal}
      onClose={() => {
       setShowMaterialsModal(false);
       setSelectedActivity(null);
      }}
      onUpdate={handleUpdateMaterials}
      activity={selectedActivity}
     />

     <AddDependenciesModal
      isOpen={showDependenciesModal}
      onClose={() => {
       setShowDependenciesModal(false);
       setSelectedActivity(null);
      }}
      onAdd={handleAddDependencies}
      activity={selectedActivity}
      activities={loadedActivities}
     />

     <ViewFullDetailsModal
      isOpen={showDetailsModal}
      onClose={() => {
       setShowDetailsModal(false);
       setSelectedActivity(null);
      }}
      activity={selectedActivity}
     />
    </>
   )}

   <GenerateReportModal
    isOpen={showReportModal}
    onClose={() => setShowReportModal(false)}
    onGenerate={handleGenerateReport}
   />

   <ExportDataModal
    isOpen={showExportModal}
    onClose={() => setShowExportModal(false)}
    onExport={handleExportData}
   />
  </div>
 );
}
