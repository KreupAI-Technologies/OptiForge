'use client';

import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { projectManagementService } from '@/services/ProjectManagementService';
import { exportToCsv } from '@/lib/export';
import { AttachmentsService } from '@/services/attachments.service';
import { MapPin, Camera, Ruler, CheckCircle, AlertTriangle, Clock, Plus, Download, Eye, Edit, FileText, Image, FileCode, ClipboardList, MessageSquare, TrendingUp } from 'lucide-react';
import {
 ScheduleSurveyModal,
 EditSurveyModal,
 UpdateMeasurementsModal,
 UploadPhotosModal,
 AddDrawingsModal,
 RecordSiteConditionsModal,
 AddIssuesModal,
 AddRecommendationsModal,
 UpdateStatusModal,
 GenerateReportModal,
 SURVEY_DRAWING_ENTITY,
 SURVEY_PHOTO_ENTITY,
 downloadSurveyReport,
 type SurveyReportSections,
 ExportDataModal,
 ViewFullDetailsModal,
} from '@/components/project-management/SiteSurveyModals';
import { compactMoney } from '@/lib/currency';

interface SiteSurvey {
 id: string;
 surveyNumber: string;
 projectId: string;
 projectName: string;
 projectType: string;
 surveyDate: string;
 siteName: string;
 siteAddress: string;
 city: string;
 state: string;
 surveyorName: string;
 surveyorContact: string;
 status: 'Scheduled' | 'In Progress' | 'Completed' | 'On Hold';
 measurements: {
  length: number;
  width: number;
  height: number;
  area: number;
 };
 accessibility: 'Good' | 'Moderate' | 'Difficult';
 powerAvailable: boolean;
 waterAvailable: boolean;
 drainageAvailable: boolean;
 floorLevel: string;
 ceilingType: string;
 wallCondition: string;
 ventilation: string;
 naturalLight: string;
 existingEquipment: string;
 obstacles: string;
 specialRequirements: string;
 photosCount: number;
 drawingsCount: number;
 issues: string[];
 recommendations: string[];
 remarks?: string | null;
 estimatedBudget: number;
 completionPercent: number;
}

export default function SiteSurveyPage() {
 const [searchQuery, setSearchQuery] = useState('');
 const [filterStatus, setFilterStatus] = useState<string>('all');
 const [showAddModal, setShowAddModal] = useState(false);
 const [selectedSurvey, setSelectedSurvey] = useState<SiteSurvey | null>(null);
 const [currentPage, setCurrentPage] = useState(1);
 const itemsPerPage = 8;

 // Modal states
 const [showScheduleModal, setShowScheduleModal] = useState(false);
 const [showEditModal, setShowEditModal] = useState(false);
 const [showMeasurementsModal, setShowMeasurementsModal] = useState(false);
 const [showPhotosModal, setShowPhotosModal] = useState(false);
 const [showDrawingsModal, setShowDrawingsModal] = useState(false);
 const [showConditionsModal, setShowConditionsModal] = useState(false);
 const [showIssuesModal, setShowIssuesModal] = useState(false);
 const [showRecommendationsModal, setShowRecommendationsModal] = useState(false);
 const [showStatusModal, setShowStatusModal] = useState(false);
 const [showGenerateReportModal, setShowGenerateReportModal] = useState(false);
 const [showExportModal, setShowExportModal] = useState(false);
 const [showDetailsModal, setShowDetailsModal] = useState(false);

 const [loadedSurveys, setLoadedSurveys] = useState<SiteSurvey[]>([]);
 const [loadError, setLoadError] = useState<string | null>(null);
 const [submitting, setSubmitting] = useState(false);
 const [actionError, setActionError] = useState<string | null>(null);
 const [actionSuccess, setActionSuccess] = useState<string | null>(null);

 const refreshSurveys = async () => {
  const rows = await projectManagementService.listPmSiteSurveys();
  setLoadedSurveys(Array.isArray(rows) ? (rows as unknown as SiteSurvey[]) : []);
 };

 useEffect(() => {
  refreshSurveys().catch((e) =>
   setLoadError(e instanceof Error ? e.message : 'Failed to load site surveys')
  );
 }, []);

 const runAction = async (fn: () => Promise<void>, success: string, close: () => void) => {
  setSubmitting(true);
  setActionError(null);
  setActionSuccess(null);
  try {
   await fn();
   await refreshSurveys();
   setActionSuccess(success);
   close();
  } catch (err) {
   setActionError(err instanceof Error ? err.message : 'Action failed');
  } finally {
   setSubmitting(false);
  }
 };

 const updateSelectedSurvey = (patch: Partial<SiteSurvey>, success: string, close: () => void) => {
  if (!selectedSurvey) { close(); return; }
  runAction(
   () => projectManagementService.updatePmSiteSurvey(selectedSurvey.id, patch as any).then(() => undefined),
   success,
   close
  );
 };

 const stats = {
  totalSurveys: loadedSurveys.length,
  completed: loadedSurveys.filter(s => s.status === 'Completed').length,
  inProgress: loadedSurveys.filter(s => s.status === 'In Progress').length,
  scheduled: loadedSurveys.filter(s => s.status === 'Scheduled').length,
  totalPhotos: loadedSurveys.reduce((sum, s) => sum + (Number(s.photosCount) || 0), 0),
  avgCompletion: loadedSurveys.length > 0 ? (loadedSurveys.reduce((sum, s) => sum + (Number(s.completionPercent) || 0), 0) / (loadedSurveys.length || 1)).toFixed(0) : '0',
 };

 const filteredSurveys = loadedSurveys.filter((survey) => {
  const matchesSearch =
   (survey.surveyNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
   (survey.projectName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
   (survey.siteName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
   (survey.city ?? '').toLowerCase().includes(searchQuery.toLowerCase());
  const matchesStatus = filterStatus === 'all' || survey.status === filterStatus;
  return matchesSearch && matchesStatus;
 });

 const totalPages = Math.ceil(filteredSurveys.length / itemsPerPage);
 const startIndex = (currentPage - 1) * itemsPerPage;
 const paginatedSurveys = filteredSurveys.slice(startIndex, startIndex + itemsPerPage);

 const getStatusColor = (status: string) => {
  switch (status) {
   case 'Completed':
    return 'bg-green-100 text-green-800';
   case 'In Progress':
    return 'bg-blue-100 text-blue-800';
   case 'Scheduled':
    return 'bg-yellow-100 text-yellow-800';
   case 'On Hold':
    return 'bg-red-100 text-red-800';
   default:
    return 'bg-gray-100 text-gray-800';
  }
 };

 const getAccessibilityColor = (accessibility: string) => {
  switch (accessibility) {
   case 'Good':
    return 'text-green-600';
   case 'Moderate':
    return 'text-yellow-600';
   case 'Difficult':
    return 'text-red-600';
   default:
    return 'text-gray-600';
  }
 };

 // Handler functions
 const handleScheduleSurvey = (data: any) => {
  runAction(
   () => projectManagementService.createPmSiteSurvey({
    ...(data ?? {}),
    status: data?.status ?? 'Scheduled',
   }).then(() => undefined),
   'Survey scheduled',
   () => setShowScheduleModal(false)
  );
 };

 const handleEditSurvey = (data: any) => {
  updateSelectedSurvey(data ?? {}, 'Survey updated', () => { setShowEditModal(false); setSelectedSurvey(null); });
 };

 const handleUpdateMeasurements = (data: any) => {
  updateSelectedSurvey(
   { measurements: { ...(selectedSurvey?.measurements ?? { length: 0, width: 0, height: 0, area: 0 }), ...(data ?? {}) } },
   'Measurements updated',
   () => { setShowMeasurementsModal(false); setSelectedSurvey(null); }
  );
 };

 // The files are stored as attachments of the survey; the survey keeps the count.
 const storeFiles = (files: FileList, kind: string, entity: string, count: 'photosCount' | 'drawingsCount', close: () => void) => {
  const survey = selectedSurvey;
  if (!survey) return;
  runAction(
   async () => {
    for (const file of Array.from(files)) {
     const named = kind ? new File([file], `${kind} - ${file.name}`, { type: file.type }) : file;
     await AttachmentsService.upload(named, entity, survey.id);
    }
    const stored = await AttachmentsService.list(entity, survey.id);
    await projectManagementService.updatePmSiteSurvey(survey.id, { [count]: stored.length });
   },
   'Files uploaded',
   close
  );
 };

 const handleUploadPhotos = (files: FileList, category: string) =>
  storeFiles(files, category, SURVEY_PHOTO_ENTITY, 'photosCount', () => { setShowPhotosModal(false); setSelectedSurvey(null); });

 const handleAddDrawings = (files: FileList, drawingType: string) =>
  storeFiles(files, drawingType, SURVEY_DRAWING_ENTITY, 'drawingsCount', () => { setShowDrawingsModal(false); setSelectedSurvey(null); });

 const handleRecordConditions = (data: any) => {
  updateSelectedSurvey(data ?? {}, 'Site conditions recorded', () => { setShowConditionsModal(false); setSelectedSurvey(null); });
 };

 const handleAddIssue = (issue: string) => {
  updateSelectedSurvey(
   { issues: [...(selectedSurvey?.issues ?? []), issue] },
   'Issue added',
   () => { setShowIssuesModal(false); setSelectedSurvey(null); }
  );
 };

 const handleAddRecommendation = (recommendation: string) => {
  updateSelectedSurvey(
   { recommendations: [...(selectedSurvey?.recommendations ?? []), recommendation] },
   'Recommendation added',
   () => { setShowRecommendationsModal(false); setSelectedSurvey(null); }
  );
 };

 const handleUpdateStatus = (data: any) => {
  updateSelectedSurvey(
   { status: String(data?.status ?? '') as SiteSurvey['status'], completionPercent: data?.completionPercent != null ? Number(data.completionPercent) : selectedSurvey?.completionPercent, remarks: data?.remarks },
   'Status updated',
   () => { setShowStatusModal(false); setSelectedSurvey(null); }
  );
 };

 const handleGenerateReport = (sections: SurveyReportSections) => {
  (selectedSurvey ? [selectedSurvey] : filteredSurveys).forEach((survey) => downloadSurveyReport(survey, sections));
  setShowGenerateReportModal(false);
  setSelectedSurvey(null);
 };

 const handleExportData = (data: any) => {
  exportToCsv('site-survey', filteredSurveys as unknown as Record<string, unknown>[]);
  setShowExportModal(false);
 };

 // Helper functions to open modals with selected survey
 const openEditModal = (survey: SiteSurvey) => {
  setSelectedSurvey(survey);
  setShowEditModal(true);
 };

 const openMeasurementsModal = (survey: SiteSurvey) => {
  setSelectedSurvey(survey);
  setShowMeasurementsModal(true);
 };

 const openPhotosModal = (survey: SiteSurvey) => {
  setSelectedSurvey(survey);
  setShowPhotosModal(true);
 };

 const openDrawingsModal = (survey: SiteSurvey) => {
  setSelectedSurvey(survey);
  setShowDrawingsModal(true);
 };

 const openConditionsModal = (survey: SiteSurvey) => {
  setSelectedSurvey(survey);
  setShowConditionsModal(true);
 };

 const openIssuesModal = (survey: SiteSurvey) => {
  setSelectedSurvey(survey);
  setShowIssuesModal(true);
 };

 const openRecommendationsModal = (survey: SiteSurvey) => {
  setSelectedSurvey(survey);
  setShowRecommendationsModal(true);
 };

 const openStatusModal = (survey: SiteSurvey) => {
  setSelectedSurvey(survey);
  setShowStatusModal(true);
 };

 const openGenerateReportModal = (survey: SiteSurvey) => {
  setSelectedSurvey(survey);
  setShowGenerateReportModal(true);
 };

 const openDetailsModal = (survey: SiteSurvey) => {
  setSelectedSurvey(survey);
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
     <h1 className="text-xl font-semibold text-gray-900">Site Survey & Preparation</h1>
     <p className="text-gray-600 mt-1">Pre-installation site assessment and planning</p>
    </div>
    <div className="flex items-center space-x-3">
     <Button
      onClick={() => setShowGenerateReportModal(true)}
     >
      <FileText />
      <span>Generate Report</span>
     </Button>
     <Button
      onClick={() => setShowExportModal(true)}
     >
      <Download />
      <span>Export Data</span>
     </Button>
     <Button
      onClick={() => setShowScheduleModal(true)}
      disabled={submitting}
     >
      <Plus />
      <span>{submitting ? 'Saving…' : 'Schedule Survey'}</span>
     </Button>
    </div>
   </div>

   {/* Statistics Cards */}
   <div className="grid grid-cols-1 md:grid-cols-6 gap-2">
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Total Surveys</p>
       <p className="text-xl font-semibold text-gray-900">{stats.totalSurveys}</p>
      </div>
      <MapPin className="h-5 w-5 text-blue-600" />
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
       <p className="text-xl font-semibold text-yellow-600">{stats.scheduled}</p>
      </div>
      <Clock className="h-5 w-5 text-yellow-600" />
     </div>
    </div>
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Total Photos</p>
       <p className="text-xl font-semibold text-gray-900">{stats.totalPhotos}</p>
      </div>
      <Camera className="h-5 w-5 text-purple-600" />
     </div>
    </div>
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Avg Progress</p>
       <p className="text-xl font-semibold text-gray-900">{stats.avgCompletion}%</p>
      </div>
      <Ruler className="h-5 w-5 text-indigo-600" />
     </div>
    </div>
   </div>

   {/* Filters */}
   <div className="bg-white p-3 rounded-lg border border-gray-200">
    <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
     <div className="md:col-span-2">
      <label className="block text-sm font-medium text-gray-700 mb-1">Search</label>
      <input
       type="text"
       placeholder="Search by survey number, project, site, city..."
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
       <option value="Completed">Completed</option>
       <option value="In Progress">In Progress</option>
       <option value="Scheduled">Scheduled</option>
       <option value="On Hold">On Hold</option>
      </select>
     </div>
    </div>
   </div>

   {/* Survey Cards Grid */}
   <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
    {paginatedSurveys.map((survey) => (
     <div key={survey.id} className="bg-white rounded-lg border border-gray-200 p-3">
      {/* Card Header */}
      <div className="flex justify-between items-start mb-2">
       <div>
        <div className="flex items-center space-x-2">
         <h3 className="text-sm font-semibold text-gray-900">{survey.surveyNumber}</h3>
         <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(survey.status)}`}>
          {survey.status}
         </span>
        </div>
        <p className="text-sm text-gray-600 mt-1">{survey.projectId} - {survey.projectType}</p>
       </div>
       <button
        onClick={() => openDetailsModal(survey)}
        className="text-blue-600 hover:text-blue-800"
       >
        <Eye className="h-4 w-4" />
       </button>
      </div>

      {/* Project Info */}
      <div className="mb-2">
       <p className="font-medium text-gray-900">{survey.projectName}</p>
       <p className="text-sm text-gray-600">{survey.siteName}</p>
       <p className="text-xs text-gray-500">{survey.siteAddress}, {survey.city}, {survey.state}</p>
      </div>

      {/* Measurements */}
      <div className="grid grid-cols-4 gap-2 mb-2 bg-gray-50 p-3 rounded-lg">
       <div>
        <p className="text-xs text-gray-500">Length</p>
        <p className="text-sm font-semibold text-gray-900">{survey.measurements?.length ?? 0}m</p>
       </div>
       <div>
        <p className="text-xs text-gray-500">Width</p>
        <p className="text-sm font-semibold text-gray-900">{survey.measurements?.width ?? 0}m</p>
       </div>
       <div>
        <p className="text-xs text-gray-500">Height</p>
        <p className="text-sm font-semibold text-gray-900">{survey.measurements?.height ?? 0}m</p>
       </div>
       <div>
        <p className="text-xs text-gray-500">Area</p>
        <p className="text-sm font-semibold text-gray-900">{survey.measurements?.area ?? 0} m²</p>
       </div>
      </div>

      {/* Site Details */}
      <div className="grid grid-cols-2 gap-2 mb-2 text-sm">
       <div className="flex items-center space-x-2">
        <span className="text-gray-600">Accessibility:</span>
        <span className={`font-medium ${getAccessibilityColor(survey.accessibility)}`}>
         {survey.accessibility}
        </span>
       </div>
       <div className="flex items-center space-x-2">
        <span className="text-gray-600">Floor:</span>
        <span className="font-medium text-gray-900">{survey.floorLevel}</span>
       </div>
       <div className="flex items-center space-x-2">
        <CheckCircle className={`h-4 w-4 ${survey.powerAvailable ? 'text-green-600' : 'text-gray-300'}`} />
        <span className="text-gray-600">Power</span>
       </div>
       <div className="flex items-center space-x-2">
        <CheckCircle className={`h-4 w-4 ${survey.waterAvailable ? 'text-green-600' : 'text-gray-300'}`} />
        <span className="text-gray-600">Water</span>
       </div>
       <div className="flex items-center space-x-2">
        <CheckCircle className={`h-4 w-4 ${survey.drainageAvailable ? 'text-green-600' : 'text-gray-300'}`} />
        <span className="text-gray-600">Drainage</span>
       </div>
       <div className="flex items-center space-x-2">
        <Camera className="h-4 w-4 text-blue-600" />
        <span className="text-gray-600">{survey.photosCount} Photos</span>
       </div>
      </div>

      {/* Issues */}
      {(survey.issues ?? []).length > 0 && (
       <div className="mb-2">
        <div className="flex items-center space-x-2 mb-2">
         <AlertTriangle className="h-4 w-4 text-yellow-600" />
         <span className="text-sm font-medium text-gray-700">{(survey.issues ?? []).length} Issues Identified</span>
        </div>
        <ul className="space-y-1">
         {survey.issues.slice(0, 2).map((issue, index) => (
          <li key={index} className="text-xs text-gray-600 ml-6">• {issue}</li>
         ))}
         {(survey.issues ?? []).length > 2 && (
          <li className="text-xs text-blue-600 ml-6">+ {(survey.issues ?? []).length - 2} more...</li>
         )}
        </ul>
       </div>
      )}

      {/* Action Buttons */}
      <div className="mb-2 pb-3 border-b border-gray-200">
       <p className="text-sm font-medium text-gray-700 mb-2">Quick Actions</p>
       <div className="grid grid-cols-4 gap-2">
        <Button
         variant="outline"
         size="sm"
         onClick={() => openEditModal(survey)}
        >
         <Edit />
         <span>Edit</span>
        </Button>
        <Button
         variant="outline"
         size="sm"
         onClick={() => openMeasurementsModal(survey)}
        >
         <Ruler />
         <span>Measures</span>
        </Button>
        <Button
         variant="outline"
         size="sm"
         onClick={() => openPhotosModal(survey)}
        >
         <Image />
         <span>Photos</span>
        </Button>
        <Button
         variant="outline"
         size="sm"
         onClick={() => openDrawingsModal(survey)}
        >
         <FileCode />
         <span>Drawings</span>
        </Button>
        <Button
         variant="outline"
         size="sm"
         onClick={() => openConditionsModal(survey)}
        >
         <ClipboardList />
         <span>Conditions</span>
        </Button>
        <Button
         variant="outline"
         size="sm"
         onClick={() => openIssuesModal(survey)}
         className="text-red-700"
        >
         <AlertTriangle />
         <span>Issues</span>
        </Button>
        <Button
         variant="outline"
         size="sm"
         onClick={() => openRecommendationsModal(survey)}
        >
         <MessageSquare />
         <span>Suggest</span>
        </Button>
        <Button
         variant="outline"
         size="sm"
         onClick={() => openStatusModal(survey)}
        >
         <TrendingUp />
         <span>Status</span>
        </Button>
        <Button
         variant="outline"
         size="sm"
         onClick={() => openGenerateReportModal(survey)}
        >
         <FileText />
         <span>Report</span>
        </Button>
        <Button
         variant="outline"
         size="sm"
         onClick={() => openDetailsModal(survey)}
        >
         <Eye />
         <span>Details</span>
        </Button>
       </div>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between pt-3 border-t border-gray-200">
       <div className="text-sm">
        <p className="text-gray-600">Surveyor: <span className="font-medium text-gray-900">{survey.surveyorName}</span></p>
        <p className="text-xs text-gray-500">{survey.surveyDate}</p>
       </div>
       <div className="text-right">
        <p className="text-sm text-gray-600">Est. Budget</p>
        <p className="font-semibold text-gray-900">{compactMoney(Number(survey.estimatedBudget) || 0)}</p>
       </div>
      </div>

      {/* Progress Bar */}
      <div className="mt-3">
       <div className="flex justify-between items-center mb-1">
        <span className="text-xs text-gray-600">Survey Progress</span>
        <span className="text-xs font-semibold text-gray-900">{survey.completionPercent}%</span>
       </div>
       <div className="w-full bg-gray-200 rounded-full h-2">
        <div
         className="bg-blue-600 h-2 rounded-full"
         style={{ width: `${survey.completionPercent}%` }}
        ></div>
       </div>
      </div>
     </div>
    ))}
   </div>

   {/* Pagination */}
   <div className="bg-white rounded-lg border border-gray-200 px-3 py-2">
    <div className="flex items-center justify-between">
     <div className="text-sm text-gray-700">
      Showing <span className="font-medium">{startIndex + 1}</span> to{' '}
      <span className="font-medium">{Math.min(startIndex + itemsPerPage, filteredSurveys.length)}</span> of{' '}
      <span className="font-medium">{filteredSurveys.length}</span> surveys
     </div>
     <div className="flex space-x-2">
      <Button
       variant="outline"
       size="sm"
       onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
       disabled={currentPage === 1}
      >
       Previous
      </Button>
      {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
       <button
        key={page}
        onClick={() => setCurrentPage(page)}
        className={`px-3 py-1 border rounded-md text-sm font-medium ${
         currentPage === page
          ? 'bg-blue-600 text-white border-blue-600'
          : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
        }`}
       >
        {page}
       </button>
      ))}
      <Button
       variant="outline"
       size="sm"
       onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
       disabled={currentPage === totalPages}
      >
       Next
      </Button>
     </div>
    </div>
   </div>

   {/* All Modals */}
   <ScheduleSurveyModal
    isOpen={showScheduleModal}
    onClose={() => setShowScheduleModal(false)}
    onSchedule={handleScheduleSurvey}
   />

   <EditSurveyModal
    isOpen={showEditModal}
    onClose={() => {
     setShowEditModal(false);
     setSelectedSurvey(null);
    }}
    onEdit={handleEditSurvey}
    survey={selectedSurvey}
   />

   <UpdateMeasurementsModal
    isOpen={showMeasurementsModal}
    onClose={() => {
     setShowMeasurementsModal(false);
     setSelectedSurvey(null);
    }}
    onUpdate={handleUpdateMeasurements}
    survey={selectedSurvey}
   />

   <UploadPhotosModal
    isOpen={showPhotosModal}
    onClose={() => {
     setShowPhotosModal(false);
     setSelectedSurvey(null);
    }}
    onUpload={handleUploadPhotos}
    survey={selectedSurvey}
   />

   <AddDrawingsModal
    isOpen={showDrawingsModal}
    onClose={() => {
     setShowDrawingsModal(false);
     setSelectedSurvey(null);
    }}
    onAdd={handleAddDrawings}
    survey={selectedSurvey}
   />

   <RecordSiteConditionsModal
    isOpen={showConditionsModal}
    onClose={() => {
     setShowConditionsModal(false);
     setSelectedSurvey(null);
    }}
    onRecord={handleRecordConditions}
    survey={selectedSurvey}
   />

   <AddIssuesModal
    isOpen={showIssuesModal}
    onClose={() => {
     setShowIssuesModal(false);
     setSelectedSurvey(null);
    }}
    onAdd={handleAddIssue}
    survey={selectedSurvey}
   />

   <AddRecommendationsModal
    isOpen={showRecommendationsModal}
    onClose={() => {
     setShowRecommendationsModal(false);
     setSelectedSurvey(null);
    }}
    onAdd={handleAddRecommendation}
    survey={selectedSurvey}
   />

   <UpdateStatusModal
    isOpen={showStatusModal}
    onClose={() => {
     setShowStatusModal(false);
     setSelectedSurvey(null);
    }}
    onUpdate={handleUpdateStatus}
    survey={selectedSurvey}
   />

   <GenerateReportModal
    isOpen={showGenerateReportModal}
    onClose={() => {
     setShowGenerateReportModal(false);
     setSelectedSurvey(null);
    }}
    onGenerate={handleGenerateReport}
   />

   <ExportDataModal
    isOpen={showExportModal}
    onClose={() => setShowExportModal(false)}
    onExport={handleExportData}
   />

   <ViewFullDetailsModal
    isOpen={showDetailsModal}
    onClose={() => {
     setShowDetailsModal(false);
     setSelectedSurvey(null);
    }}
    survey={selectedSurvey}
   />
  </div>
 );
}
