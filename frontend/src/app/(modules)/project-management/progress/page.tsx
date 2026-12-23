'use client';

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import { projectManagementService } from '@/services/ProjectManagementService';
import { exportToCsv } from '@/lib/export';
import { AttachmentsService } from '@/services/attachments.service';
import { apiError, progressService, ProgressKpis } from '@/services/pm-planning.service';
import {
  Calendar,
  Plus,
  Save,
  Users,
  Clock,
  Camera,
  FileText,
  CheckCircle,
  AlertCircle,
  TrendingUp,
  BarChart,
  Target,
  Filter,
  Download,
  Share2,
  Eye,
  Image,
  Edit3,
} from 'lucide-react';
import {
 UpdateProgressModal,
 AddMilestoneProgressModal,
 LogActivityModal,
 ViewProgressReportModal,
 CompareProgressModal,
 SetKPIsModal,
 FilterProgressModal,
 ExportProgressModal,
 AddPhotoModal,
 ViewTimelineModal,
 ShareProgressModal,
 ViewDetailsModal,
} from '@/components/project-management/ProgressModals';
import { openUrl } from '@/lib/safe-url';

interface ProgressEntry {
 id: string;
 date: string;
 workPackage: string;
 activity: string;
 plannedWork: string;
 actualWork: string;
 completionPercent: number;
 laborDeployed: number;
 hoursWorked: number;
 materialUsed: string;
 equipmentUsed: string;
 issues: string;
 photos: number;
 weather: string;
 safetyIncidents: number;
 reportedBy: string;
 status: 'Draft' | 'Submitted' | 'Approved';
}


export default function DailyProgressPage() {
 const [entries, setEntries] = useState<ProgressEntry[]>([]);
  useEffect(() => {
    projectManagementService.listProgressEntries().then((rows) => {
      if (Array.isArray(rows)) setEntries(rows as unknown as ProgressEntry[]);
    });
  }, []);
 const [showAddModal, setShowAddModal] = useState(false);
 const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
 const [newEntry, setNewEntry] = useState({
  workPackage: '',
  activity: '',
  plannedWork: '',
  actualWork: '',
  completionPercent: 0,
  laborDeployed: 0,
  hoursWorked: 0,
  materialUsed: '',
  equipmentUsed: '',
  issues: '',
  weather: 'Clear',
  safetyIncidents: 0,
 });

 // Modal states
 const [showUpdateModal, setShowUpdateModal] = useState(false);
 const [showAddMilestoneModal, setShowAddMilestoneModal] = useState(false);
 const [showLogActivityModal, setShowLogActivityModal] = useState(false);
 const [showViewReportModal, setShowViewReportModal] = useState(false);
 const [showCompareModal, setShowCompareModal] = useState(false);
 const [showSetKPIsModal, setShowSetKPIsModal] = useState(false);
 const [showFilterModal, setShowFilterModal] = useState(false);
 const [showExportModal, setShowExportModal] = useState(false);
 const [showAddPhotoModal, setShowAddPhotoModal] = useState(false);
 const [showTimelineModal, setShowTimelineModal] = useState(false);
 const [showShareModal, setShowShareModal] = useState(false);
 const [showDetailsModal, setShowDetailsModal] = useState(false);
 const [selectedEntry, setSelectedEntry] = useState<ProgressEntry | null>(null);
 const [filters, setFilters] = useState({ dateRange: 'all', status: 'all' });
 const [kpis, setKpis] = useState<ProgressKpis | null>(null);
 const [actionError, setActionError] = useState<string | null>(null);

 useEffect(() => {
  progressService.kpis().then(setKpis).catch(() => setKpis(null));
 }, []);

 const inRange = (date: string) => {
  if (filters.dateRange === 'all') return true;
  const d = new Date(date);
  const now = new Date();
  if (filters.dateRange === 'today') return date === now.toISOString().split('T')[0];
  const days = filters.dateRange === 'week' ? 7 : 31;
  return now.getTime() - d.getTime() <= days * 86_400_000;
 };
 const visibleEntries = entries.filter(
  (e) => (!selectedDate || e.date === selectedDate) && inRange(e.date) && (filters.status === 'all' || e.status === filters.status),
 );

 // Calculate statistics
 const todayEntries = entries.filter(e => e.date === new Date().toISOString().split('T')[0]);
 const stats = {
  totalEntries: entries.length,
  todayEntries: todayEntries.length,
  avgCompletion: entries.length ? Math.round(entries.reduce((sum, e) => sum + (Number(e.completionPercent) || 0), 0) / (entries.length || 1)) : 0,
  totalLabor: entries.reduce((sum, e) => sum + (Number(e.laborDeployed) || 0), 0),
  totalHours: entries.reduce((sum, e) => sum + (Number(e.hoursWorked) || 0), 0),
  safetyIncidents: entries.reduce((sum, e) => sum + (Number(e.safetyIncidents) || 0), 0),
 };

 const formatDate = (dateString: string) => {
  return dateText(dateString, 'en-IN', {
   day: '2-digit',
   month: 'short',
   year: 'numeric',
  });
 };

 const getStatusColor = (status: string) => {
  switch (status) {
   case 'Approved': return 'bg-green-100 text-green-700';
   case 'Submitted': return 'bg-blue-100 text-blue-700';
   case 'Draft': return 'bg-gray-100 text-gray-700';
   default: return 'bg-gray-100 text-gray-700';
  }
 };

 const handleSaveEntry = async () => {
  const created = await projectManagementService.createProgressEntry({
   ...newEntry,
   date: selectedDate,
  } as any);
  if (created) await reloadEntries();
  setShowAddModal(false);
 };

 const reloadEntries = async () => {
  const rows = await projectManagementService.listProgressEntries();
  if (Array.isArray(rows)) setEntries(rows as unknown as ProgressEntry[]);
 };

 // Modal handlers
 const handleUpdateProgress = async (data: any) => {
  if (selectedEntry) {
   try {
    await progressService.update(selectedEntry.id, {
     completionPercent: Number(data?.progress ?? selectedEntry.completionPercent),
    });
    setActionError(null);
   } catch (e) {
    setActionError(apiError(e, 'Update failed'));
   }
   await reloadEntries();
  }
  setShowUpdateModal(false);
  setSelectedEntry(null);
 };

 const handleAddMilestone = async (data: any) => {
  const created = await projectManagementService.createProgressEntry({
   activity: data?.milestone,
   status: data?.status,
   date: data?.completionDate,
  } as any);
  if (created) await reloadEntries();
  setShowAddMilestoneModal(false);
 };

 const handleLogActivity = async (data: any) => {
  const created = await projectManagementService.createProgressEntry({
   activity: data?.activity,
   date: new Date().toISOString().split('T')[0],
  } as any);
  if (created) await reloadEntries();
  setShowLogActivityModal(false);
 };

 const handleSetKPIs = async (data: ProgressKpis) => {
  try {
   setKpis(await progressService.setKpis(data));
   setActionError(null);
  } catch (e) {
   setActionError(apiError(e, 'Could not save KPIs'));
  }
  setShowSetKPIsModal(false);
 };

 const handleFilterProgress = (data: { dateRange: string; status: string }) => {
  setFilters(data);
  setSelectedDate('');
  setShowFilterModal(false);
 };

 const handleExportProgress = (data: any) => {
  exportToCsv('progress-entries', visibleEntries as unknown as Record<string, unknown>[]);
  setShowExportModal(false);
 };

 /** Upload the chosen photos as attachments of the entry and record the count. */
 const handleAddPhoto = async (files: File[]) => {
  if (!selectedEntry || !files.length) return;
  try {
   for (const f of files) await AttachmentsService.upload(f, 'pm_progress_entry', selectedEntry.id);
   const all = await AttachmentsService.list('pm_progress_entry', selectedEntry.id);
   await progressService.update(selectedEntry.id, { photos: all.length });
   await reloadEntries();
   setActionError(null);
   setShowAddPhotoModal(false);
  } catch (e) {
   setActionError(apiError(e, 'Photo upload failed'));
  }
 };

 /** Opens the user's mail client with the entry summary; nothing is sent from here. */
 const handleShareProgress = (data: { email: string }) => {
  const e = selectedEntry;
  const body = e
   ? `Progress on ${e.date}: ${e.activity}\nCompletion: ${e.completionPercent}%\nWork done: ${e.actualWork ?? ''}\nIssues: ${e.issues || 'none'}\nStatus: ${e.status}`
   : visibleEntries.map((x) => `${x.date} ${x.activity}: ${x.completionPercent}%`).join('\n');
  openUrl(`mailto:${encodeURIComponent(data.email)}?subject=${encodeURIComponent('Project progress update')}&body=${encodeURIComponent(body)}`);
  setShowShareModal(false);
 };

 const runWorkflow = async (fn: () => Promise<unknown>) => {
  try {
   await fn();
   setActionError(null);
   await reloadEntries();
  } catch (e) {
   setActionError(apiError(e, 'Action failed'));
  }
 };
 const handleReview = (entryId: string) => runWorkflow(() => progressService.approve(entryId));

 // Helper functions to open modals with context
 const openUpdateModal = (entry: ProgressEntry) => {
  setSelectedEntry(entry);
  setShowUpdateModal(true);
 };

 const openDetailsModal = (entry: ProgressEntry) => {
  setSelectedEntry(entry);
  setShowDetailsModal(true);
 };

 const openAddPhotoModal = (entry: ProgressEntry) => {
  setSelectedEntry(entry);
  setShowAddPhotoModal(true);
 };

 const openShareModal = (entry: ProgressEntry) => {
  setSelectedEntry(entry);
  setShowShareModal(true);
 };

 return (
  <div className="w-full h-screen overflow-y-auto overflow-x-hidden">
   <div className="px-3 py-2 space-y-2">
    {/* Enhanced Header Section */}
    <div className="rounded-lg p-3 mb-2 bg-white border border-gray-200 text-gray-900">
     <div className="flex items-center justify-between mb-2">
      <div>
       <h1 className="text-xl font-semibold text-gray-900 mb-1">Daily Progress Tracking</h1>
       <p className="text-gray-600">Monitor and manage daily project progress with comprehensive tracking</p>
      </div>
     </div>

     {/* Action Buttons */}
     <div className="flex flex-wrap gap-2">
      <Button
       variant="ghost"
       onClick={() => setShowAddModal(true)}
      >
       <Plus />
       <span className="text-sm font-medium">Add Entry</span>
      </Button>
      <Button
       onClick={() => setShowAddMilestoneModal(true)}
      >
       <Target />
       <span className="text-sm font-medium">Add Milestone</span>
      </Button>
      <Button
       onClick={() => setShowLogActivityModal(true)}
      >
       <Edit3 />
       <span className="text-sm font-medium">Log Activity</span>
      </Button>
      <Button
       onClick={() => setShowViewReportModal(true)}
      >
       <FileText />
       <span className="text-sm font-medium">View Report</span>
      </Button>
      <Button
       onClick={() => setShowCompareModal(true)}
      >
       <BarChart />
       <span className="text-sm font-medium">Compare</span>
      </Button>
      <Button
       onClick={() => setShowSetKPIsModal(true)}
      >
       <Target />
       <span className="text-sm font-medium">Set KPIs</span>
      </Button>
      <Button
       onClick={() => setShowFilterModal(true)}
      >
       <Filter />
       <span className="text-sm font-medium">Filter</span>
      </Button>
      <Button
       onClick={() => setShowExportModal(true)}
      >
       <Download />
       <span className="text-sm font-medium">Export</span>
      </Button>
      <Button
       onClick={() => setShowTimelineModal(true)}
      >
       <TrendingUp />
       <span className="text-sm font-medium">Timeline</span>
      </Button>
     </div>
    </div>

    {/* Statistics Cards */}
    <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-2">
    <div className="bg-white rounded-lg border border-gray-200 p-3">
     <div className="flex items-center justify-between mb-2">
      <p className="text-sm text-gray-600">Total Entries</p>
      <FileText className="w-4 h-4 text-blue-600" />
     </div>
     <p className="text-xl font-semibold text-gray-900">{stats.totalEntries}</p>
     <p className="text-xs text-gray-500 mt-1">{stats.todayEntries} today</p>
    </div>

    <div className="bg-white rounded-lg border border-gray-200 p-3">
     <div className="flex items-center justify-between mb-2">
      <p className="text-sm text-gray-600">Avg Completion</p>
      <CheckCircle className="w-4 h-4 text-green-600" />
     </div>
     <p className="text-xl font-semibold text-green-900">{stats.avgCompletion}%</p>
    </div>

    <div className="bg-white rounded-lg border border-gray-200 p-3">
     <div className="flex items-center justify-between mb-2">
      <p className="text-sm text-gray-600">Total Labor</p>
      <Users className="w-4 h-4 text-purple-600" />
     </div>
     <p className="text-xl font-semibold text-purple-900">{stats.totalLabor}</p>
     <p className="text-xs text-gray-500 mt-1">person-days</p>
    </div>

    <div className="bg-white rounded-lg border border-gray-200 p-3">
     <div className="flex items-center justify-between mb-2">
      <p className="text-sm text-gray-600">Total Hours</p>
      <Clock className="w-4 h-4 text-orange-600" />
     </div>
     <p className="text-xl font-semibold text-orange-900">{stats.totalHours}</p>
     <p className="text-xs text-gray-500 mt-1">manhours</p>
    </div>

    <div className="bg-white rounded-lg border border-gray-200 p-3">
     <div className="flex items-center justify-between mb-2">
      <p className="text-sm text-gray-600">Safety</p>
      <AlertCircle className={`w-5 h-5 ${stats.safetyIncidents === 0 ? 'text-green-600' : 'text-red-600'}`} />
     </div>
     <p className={`text-xl font-semibold ${stats.safetyIncidents === 0 ? 'text-green-900' : 'text-red-900'}`}>
      {stats.safetyIncidents}
     </p>
     <p className="text-xs text-gray-500 mt-1">incidents</p>
    </div>

    <div className="bg-white rounded-lg border border-gray-200 p-3">
     <div className="flex items-center justify-between mb-2">
      <p className="text-sm text-gray-600">Photos</p>
      <Camera className="w-4 h-4 text-blue-600" />
     </div>
     <p className="text-xl font-semibold text-blue-900">
      {entries.reduce((sum, e) => sum + (Number(e.photos) || 0), 0)}
     </p>
     <p className="text-xs text-gray-500 mt-1">total photos</p>
    </div>
   </div>

   {/* Date Filter */}
   <div className="bg-white rounded-lg border border-gray-200 p-3">
    <div className="flex items-center gap-2">
     <Calendar className="w-4 h-4 text-gray-400" />
     <input
      type="date"
      value={selectedDate}
      onChange={(e) => setSelectedDate(e.target.value)}
      className="h-8 rounded border border-gray-300 px-2 text-sm"
     />
     <p className="text-sm text-gray-600">
      Showing entries for: <span className="font-medium text-gray-900">{formatDate(selectedDate)}</span>
     </p>
    </div>
   </div>

   {/* Progress Entries */}
   <div className="space-y-2">
    {(kpis || actionError) && (
     <div className="space-y-2">
      {actionError && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{actionError}</div>}
      {kpis && (
       <div className={`p-3 rounded-lg border text-sm ${stats.avgCompletion >= kpis.targetProgress ? 'bg-green-50 border-green-200 text-green-800' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
        Average completion {stats.avgCompletion}% against a {kpis.targetProgress}% target · task completion target {kpis.taskCompletion}% · budget variance limit {kpis.budgetVariance}%
       </div>
      )}
     </div>
    )}
    {visibleEntries
     .map((entry) => (
      <div key={entry.id} className="bg-white rounded-lg border border-gray-200 p-3">
       <div className="flex items-start justify-between mb-2">
        <div className="flex-1">
         <div className="flex items-center gap-3 mb-2">
          <h3 className="text-sm font-semibold text-gray-900">{entry.activity}</h3>
          <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(entry.status)}`}>
           {entry.status}
          </span>
          <span className="px-2.5 py-0.5 bg-gray-100 text-gray-700 rounded text-xs">
           {entry.workPackage}
          </span>
         </div>
         <div className="flex items-center gap-2 text-sm text-gray-600">
          <div className="flex items-center gap-1">
           <Calendar className="w-4 h-4" />
           {formatDate(entry.date)}
          </div>
          <div className="flex items-center gap-1">
           <Users className="w-4 h-4" />
           {entry.laborDeployed} workers
          </div>
          <div className="flex items-center gap-1">
           <Clock className="w-4 h-4" />
           {entry.hoursWorked} hours
          </div>
          <div className="flex items-center gap-1">
           <Camera className="w-4 h-4" />
           {entry.photos} photos
          </div>
         </div>
        </div>
        <div className="text-right">
         <div className="flex items-center gap-2 justify-end mb-1">
          <div className="w-24 bg-gray-200 rounded-full h-2">
           <div
            className="bg-blue-600 h-2 rounded-full"
            style={{ width: `${entry.completionPercent}%` }}
           ></div>
          </div>
          <span className="text-sm font-semibold text-blue-900">{entry.completionPercent}%</span>
         </div>
         <p className="text-xs text-gray-500">Progress</p>
        </div>
       </div>

       <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-2">
        <div className="bg-blue-50 rounded-lg p-3">
         <p className="text-xs font-medium text-blue-900 mb-2">Planned Work</p>
         <p className="text-sm text-gray-700">{entry.plannedWork}</p>
        </div>
        <div className="bg-green-50 rounded-lg p-3">
         <p className="text-xs font-medium text-green-900 mb-2">Actual Work</p>
         <p className="text-sm text-gray-700">{entry.actualWork}</p>
        </div>
       </div>

       <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-2">
        <div>
         <p className="text-xs font-medium text-gray-600 mb-1">Materials Used</p>
         <p className="text-sm text-gray-900">{entry.materialUsed}</p>
        </div>
        <div>
         <p className="text-xs font-medium text-gray-600 mb-1">Equipment Used</p>
         <p className="text-sm text-gray-900">{entry.equipmentUsed}</p>
        </div>
       </div>

       {entry.issues && entry.issues !== 'None' && (
        <div className="bg-yellow-50 border border-yellow-200 p-3 mb-2">
         <div className="flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-yellow-600 flex-shrink-0 mt-0.5" />
          <div>
           <p className="text-xs font-medium text-yellow-900 mb-1">Issues Reported</p>
           <p className="text-sm text-yellow-800">{entry.issues}</p>
          </div>
         </div>
        </div>
       )}

       <div className="pt-3 border-t border-gray-200">
        <div className="flex items-center gap-3 text-sm mb-2">
         <div>
          <span className="text-gray-600">Weather: </span>
          <span className="font-medium text-gray-900">{entry.weather}</span>
         </div>
         <div>
          <span className="text-gray-600">Safety Incidents: </span>
          <span className={`font-medium ${entry.safetyIncidents === 0 ? 'text-green-900' : 'text-red-900'}`}>
           {entry.safetyIncidents}
          </span>
         </div>
         <div>
          <span className="text-gray-600">Reported by: </span>
          <span className="font-medium text-gray-900">{entry.reportedBy}</span>
         </div>
        </div>

        {/* Enhanced Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
         <span className={`px-1.5 py-0.5 text-xs rounded ${getStatusColor(entry.status)}`}>{entry.status}</span>
         {entry.status === 'Draft' && (
          <Button size="sm" onClick={() => runWorkflow(() => progressService.submit(entry.id))}>
           <CheckCircle />
           Submit
          </Button>
         )}
         {entry.status === 'Submitted' && (
          <>
           <Button size="sm" onClick={() => runWorkflow(() => progressService.approve(entry.id))}>
            <CheckCircle />
            Approve
           </Button>
           <Button
            variant="outline"
            size="sm"
            onClick={() => {
             const notes = window.prompt('Why is this entry being returned?') ?? undefined;
             if (notes !== undefined) runWorkflow(() => progressService.returnToDraft(entry.id, notes));
            }}
            className="text-red-700"
           >
            <AlertCircle />
            Return
           </Button>
          </>
         )}
         <Button
          variant="outline"
          size="sm"
          onClick={() => openDetailsModal(entry)}
         >
          <Eye />
          View Details
         </Button>
         <Button
          variant="outline"
          size="sm"
          onClick={() => openAddPhotoModal(entry)}
         >
          <Camera />
          View Photos
         </Button>
         <Button
          variant="outline"
          size="sm"
          onClick={() => openUpdateModal(entry)}
         >
          <Edit3 />
          Edit
         </Button>
         <Button
          variant="outline"
          size="sm"
          onClick={() => openAddPhotoModal(entry)}
         >
          <Image />
          Add Photo
         </Button>
         <Button
          variant="outline"
          size="sm"
          onClick={() => openShareModal(entry)}
         >
          <Share2 />
          Share
         </Button>
        </div>
       </div>
      </div>
     ))}
   </div>

   {/* Add Entry Modal */}
   {showAddModal && (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
     <div className="bg-white rounded-lg w-full max-h-[90vh] overflow-y-auto">
      <div className="p-3 border-b border-gray-200 sticky top-0 bg-white">
       <h2 className="text-base font-semibold text-gray-900">Add Daily Progress Entry</h2>
      </div>

      <div className="p-3 space-y-2">
       <div className="grid grid-cols-2 gap-2">
        <div>
         <label className="block text-sm font-medium text-gray-700 mb-2">Date</label>
         <input
          type="date"
          className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
          value={selectedDate}
          onChange={(e) => setSelectedDate(e.target.value)}
         />
        </div>
        <div>
         <label className="block text-sm font-medium text-gray-700 mb-2">Work Package</label>
         <select
          className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
          value={newEntry.workPackage}
          onChange={(e) => setNewEntry({ ...newEntry, workPackage: e.target.value })}
         >
          <option value="">Select...</option>
          <option>Equipment Installation</option>
          <option>Civil Work</option>
          <option>Testing & Commissioning</option>
         </select>
        </div>
       </div>

       <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">Activity</label>
        <input
         type="text"
         className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
         placeholder="e.g., Cooking Equipment Installation"
         value={newEntry.activity}
         onChange={(e) => setNewEntry({ ...newEntry, activity: e.target.value })}
        />
       </div>

       <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">Planned Work</label>
        <textarea
         rows={3}
         className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
         placeholder="What was planned for today..."
         value={newEntry.plannedWork}
         onChange={(e) => setNewEntry({ ...newEntry, plannedWork: e.target.value })}
        />
       </div>

       <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">Actual Work Completed</label>
        <textarea
         rows={3}
         className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
         placeholder="What was actually completed..."
         value={newEntry.actualWork}
         onChange={(e) => setNewEntry({ ...newEntry, actualWork: e.target.value })}
        />
       </div>

       <div className="grid grid-cols-3 gap-2">
        <div>
         <label className="block text-sm font-medium text-gray-700 mb-2">Completion %</label>
         <input
          type="number"
          className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
          placeholder="0-100"
          min="0"
          max="100"
          value={newEntry.completionPercent}
          onChange={(e) => setNewEntry({ ...newEntry, completionPercent: Number(e.target.value) })}
         />
        </div>
        <div>
         <label className="block text-sm font-medium text-gray-700 mb-2">Labor Deployed</label>
         <input
          type="number"
          className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
          placeholder="Number of workers"
          value={newEntry.laborDeployed}
          onChange={(e) => setNewEntry({ ...newEntry, laborDeployed: Number(e.target.value) })}
         />
        </div>
        <div>
         <label className="block text-sm font-medium text-gray-700 mb-2">Hours Worked</label>
         <input
          type="number"
          className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
          placeholder="Total manhours"
          value={newEntry.hoursWorked}
          onChange={(e) => setNewEntry({ ...newEntry, hoursWorked: Number(e.target.value) })}
         />
        </div>
       </div>

       <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">Materials Used</label>
        <textarea
         rows={2}
         className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
         placeholder="List materials consumed..."
         value={newEntry.materialUsed}
         onChange={(e) => setNewEntry({ ...newEntry, materialUsed: e.target.value })}
        />
       </div>

       <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">Equipment Used</label>
        <textarea
         rows={2}
         className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
         placeholder="List equipment used..."
         value={newEntry.equipmentUsed}
         onChange={(e) => setNewEntry({ ...newEntry, equipmentUsed: e.target.value })}
        />
       </div>

       <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">Issues / Challenges</label>
        <textarea
         rows={2}
         className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
         placeholder="Any issues encountered..."
         value={newEntry.issues}
         onChange={(e) => setNewEntry({ ...newEntry, issues: e.target.value })}
        />
       </div>

       <div className="grid grid-cols-2 gap-2">
        <div>
         <label className="block text-sm font-medium text-gray-700 mb-2">Weather Conditions</label>
         <select
          className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
          value={newEntry.weather}
          onChange={(e) => setNewEntry({ ...newEntry, weather: e.target.value })}
         >
          <option>Clear</option>
          <option>Cloudy</option>
          <option>Rain</option>
          <option>Heavy Rain</option>
         </select>
        </div>
        <div>
         <label className="block text-sm font-medium text-gray-700 mb-2">Safety Incidents</label>
         <input
          type="number"
          className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
          placeholder="0"
          min="0"
          value={newEntry.safetyIncidents}
          onChange={(e) => setNewEntry({ ...newEntry, safetyIncidents: Number(e.target.value) })}
         />
        </div>
       </div>
      </div>

      <div className="p-3 border-t border-gray-200 flex items-center justify-end gap-3 sticky bottom-0 bg-white">
       <Button
        variant="outline"
        onClick={() => setShowAddModal(false)}
       >
        Cancel
       </Button>
       <Button
        onClick={handleSaveEntry}
       >
        <Save />
        Save Entry
       </Button>
      </div>
     </div>
    </div>
   )}

   {/* All 12 Progress Modals */}
   <UpdateProgressModal
    isOpen={showUpdateModal}
    onClose={() => setShowUpdateModal(false)}
    onUpdate={handleUpdateProgress}
   />

   <AddMilestoneProgressModal
    isOpen={showAddMilestoneModal}
    onClose={() => setShowAddMilestoneModal(false)}
    onAdd={handleAddMilestone}
   />

   <LogActivityModal
    isOpen={showLogActivityModal}
    onClose={() => setShowLogActivityModal(false)}
    onLog={handleLogActivity}
   />

   <ViewProgressReportModal
    isOpen={showViewReportModal}
    onClose={() => setShowViewReportModal(false)}
    entries={entries}
    pending={entries.filter((e) => e.status === 'Submitted').map((e) => ({ id: e.id, label: `${e.date} · ${e.activity}` }))}
    onReview={handleReview}
   />

   <CompareProgressModal
    entries={entries}
    target={kpis?.targetProgress ?? null}
    isOpen={showCompareModal}
    onClose={() => setShowCompareModal(false)}
   />

   <SetKPIsModal
    isOpen={showSetKPIsModal}
    onClose={() => setShowSetKPIsModal(false)}
    initial={kpis}
    onSet={handleSetKPIs}
   />

   <FilterProgressModal
    isOpen={showFilterModal}
    onClose={() => setShowFilterModal(false)}
    onApply={handleFilterProgress}
   />

   <ExportProgressModal
    isOpen={showExportModal}
    onClose={() => setShowExportModal(false)}
    onExport={handleExportProgress}
   />

   <AddPhotoModal
    isOpen={showAddPhotoModal}
    onClose={() => setShowAddPhotoModal(false)}
    entryId={selectedEntry?.id}
    onAdd={handleAddPhoto}
   />

   <ViewTimelineModal
    isOpen={showTimelineModal}
    onClose={() => setShowTimelineModal(false)}
    events={[...entries]
     .sort((a, b) => String(a.date).localeCompare(String(b.date)))
     .map((e) => ({
      id: e.id,
      date: e.date,
      title: e.activity || e.workPackage || 'Progress entry',
      type: e.workPackage ? 'Phase' : 'Milestone',
      desc: e.actualWork || e.plannedWork || '',
      status: e.completionPercent >= 100 ? 'Done' : e.completionPercent > 0 ? 'Active' : 'Pending',
     }))}
    onDetails={(id: string) => {
     const e = entries.find((x) => x.id === id);
     if (e) { setShowTimelineModal(false); openDetailsModal(e); }
    }}
   />

   <ShareProgressModal
    isOpen={showShareModal}
    onClose={() => setShowShareModal(false)}
    onShare={handleShareProgress}
   />

   <ViewDetailsModal
    isOpen={showDetailsModal}
    onClose={() => setShowDetailsModal(false)}
    progress={selectedEntry}
   />
   </div>
  </div>
 );
}
