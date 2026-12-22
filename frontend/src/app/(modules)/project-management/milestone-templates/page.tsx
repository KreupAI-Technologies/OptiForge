'use client';

import { dateText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { exportToCsv } from '@/lib/export';
import { projectManagementService, PmMilestoneTemplate } from '@/services/ProjectManagementService';
import {
 Flag,
 Plus,
 Edit,
 Copy,
 Trash2,
 Eye,
 Clock,
 CheckCircle,
 Calendar,
 DollarSign,
 FileText,
 Users,
 AlertCircle,
 TrendingUp,
 Settings,
 Download,
 Upload,
} from 'lucide-react';
import {
 CreateMilestoneTemplateModal,
 EditMilestoneTemplateModal,
 DuplicateMilestoneTemplateModal,
 DeleteMilestoneTemplateModal,
 ManageMilestonesModal,
 ViewTemplateDetailsModal,
 ExportTemplateModal,
 ImportTemplateModal,
} from '@/components/project-management/MilestoneTemplatesModals';

interface MilestoneTemplate {
 id: string;
 templateName: string;
 projectType: string;
 description: string;
 totalMilestones: number;
 estimatedDuration: string;
 milestones: Milestone[];
 usageCount: number;
 lastUsed: string;
 createdBy: string;
 createdDate: string;
 isActive: boolean;
}

interface Milestone {
 milestoneName: string;
 phase: string;
 order: number;
 description: string;
 duration: string;
 paymentPercentage?: number;
 dependencies: string[];
 deliverables: string[];
 approvalRequired: boolean;
 criticalMilestone: boolean;
}

export default function MilestoneTemplatesPage() {
 const [searchTerm, setSearchTerm] = useState('');
 const [projectTypeFilter, setProjectTypeFilter] = useState('all');
 const [showCreateModal, setShowCreateModal] = useState(false);
 const [selectedTemplate, setSelectedTemplate] = useState<MilestoneTemplate | null>(null);
 const [showDetailModal, setShowDetailModal] = useState(false);
 const [templates, setTemplates] = useState<MilestoneTemplate[]>([]);
 const [isLoading, setIsLoading] = useState(true);
 const [loadError, setLoadError] = useState<string | null>(null);

 const normalizeTemplate = (t: PmMilestoneTemplate): MilestoneTemplate => {
  const milestones = Array.isArray(t.milestones) ? t.milestones : [];
  return {
   id: String(t.id),
   templateName: t.templateName ?? '',
   projectType: t.projectType ?? '',
   description: t.description ?? '',
   totalMilestones: Number(t.totalMilestones ?? milestones.length),
   estimatedDuration: t.estimatedDuration ?? '',
   milestones,
   usageCount: Number(t.usageCount ?? 0),
   lastUsed: t.lastUsed ?? '',
   createdBy: t.createdBy ?? '',
   createdDate: t.createdDate ?? '',
   isActive: t.isActive ?? true,
  };
 };

 useEffect(() => {
  let mounted = true;
  const load = async () => {
   setIsLoading(true);
   setLoadError(null);
   try {
    const rows = await projectManagementService.listMilestoneTemplates();
    if (mounted) setTemplates(rows.map(normalizeTemplate));
   } catch (err) {
    console.error('Error loading milestone templates:', err);
    if (mounted) setLoadError('Failed to load milestone templates');
   } finally {
    if (mounted) setIsLoading(false);
   }
  };
  load();
  return () => {
   mounted = false;
  };
 }, []);

 // New modal states
 const [showEditModal, setShowEditModal] = useState(false);
 const [showDuplicateModal, setShowDuplicateModal] = useState(false);
 const [showDeleteModal, setShowDeleteModal] = useState(false);
 const [showManageMilestonesModal, setShowManageMilestonesModal] = useState(false);
 const [showViewDetailsModal, setShowViewDetailsModal] = useState(false);
 const [showExportModal, setShowExportModal] = useState(false);
 const [showImportModal, setShowImportModal] = useState(false);

 const [isSaving, setIsSaving] = useState(false);

 const reloadTemplates = async () => {
  const rows = await projectManagementService.listMilestoneTemplates();
  setTemplates(rows.map(normalizeTemplate));
 };

 // Handlers
 const handleCreate = async (data: any) => {
  setIsSaving(true);
  try {
   const created = await projectManagementService.createMilestoneTemplate(data);
   if (!created) throw new Error('Create failed');
   await reloadTemplates();
   setShowCreateModal(false);
  } catch (err) {
   alert(err instanceof Error ? err.message : 'Failed to create template');
  } finally {
   setIsSaving(false);
  }
 };

 const handleEdit = (template: MilestoneTemplate) => {
  setSelectedTemplate(template);
  setShowEditModal(true);
 };

 const handleDuplicate = (template: MilestoneTemplate) => {
  setSelectedTemplate(template);
  setShowDuplicateModal(true);
 };

 const handleDelete = (template: MilestoneTemplate) => {
  setSelectedTemplate(template);
  setShowDeleteModal(true);
 };

 const handleManageMilestones = (template: MilestoneTemplate) => {
  setSelectedTemplate(template);
  setShowManageMilestonesModal(true);
 };

 const handleViewDetails = (template: MilestoneTemplate) => {
  setSelectedTemplate(template);
  setShowViewDetailsModal(true);
 };

 const handleExport = (template: MilestoneTemplate) => {
  setSelectedTemplate(template);
  setShowExportModal(true);
 };

 const handleEditSave = async (data: any) => {
  if (!selectedTemplate) return;
  setIsSaving(true);
  try {
   const updated = await projectManagementService.updateMilestoneTemplate(selectedTemplate.id, data);
   if (!updated) throw new Error('Update failed');
   await reloadTemplates();
   setShowEditModal(false);
   setSelectedTemplate(null);
  } catch (err) {
   alert(err instanceof Error ? err.message : 'Failed to update template');
  } finally {
   setIsSaving(false);
  }
 };

 const handleDuplicateSave = async (data: any) => {
  setIsSaving(true);
  try {
   const { id, ...rest } = data ?? {};
   const created = await projectManagementService.createMilestoneTemplate(rest);
   if (!created) throw new Error('Duplicate failed');
   await reloadTemplates();
   setShowDuplicateModal(false);
   setSelectedTemplate(null);
  } catch (err) {
   alert(err instanceof Error ? err.message : 'Failed to duplicate template');
  } finally {
   setIsSaving(false);
  }
 };

 const handleDeleteConfirm = async () => {
  if (selectedTemplate) {
   try {
    await projectManagementService.deleteMilestoneTemplate(selectedTemplate.id);
    setTemplates((prev) => prev.filter((t) => t.id !== selectedTemplate.id));
   } catch (err) {
    alert(err instanceof Error ? err.message : 'Failed to delete template');
   }
  }
  setShowDeleteModal(false);
  setSelectedTemplate(null);
 };

 const handleMilestonesSave = async (data: any) => {
  if (!selectedTemplate) return;
  setIsSaving(true);
  try {
   const milestones = Array.isArray(data?.milestones) ? data.milestones : data;
   const updated = await projectManagementService.updateMilestoneTemplate(selectedTemplate.id, {
    milestones,
    totalMilestones: Array.isArray(milestones) ? milestones.length : selectedTemplate.totalMilestones,
   } as any);
   if (!updated) throw new Error('Save failed');
   await reloadTemplates();
   setShowManageMilestonesModal(false);
   setSelectedTemplate(null);
  } catch (err) {
   alert(err instanceof Error ? err.message : 'Failed to save milestones');
  } finally {
   setIsSaving(false);
  }
 };

 const handleExportSave = (data: any) => {
  exportToCsv('milestone-templates', filteredTemplates as unknown as Record<string, unknown>[]);
  setShowExportModal(false);
  setSelectedTemplate(null);
 };

 const handleImport = async (data: any) => {
  setIsSaving(true);
  try {
   const rows = Array.isArray(data) ? data : [data];
   for (const row of rows) {
    if (row) await projectManagementService.createMilestoneTemplate(row);
   }
   await reloadTemplates();
   setShowImportModal(false);
  } catch (err) {
   alert(err instanceof Error ? err.message : 'Failed to import templates');
  } finally {
   setIsSaving(false);
  }
 };

 // Seed fallback data used only when the API returns no rows.

 // Show real API data only; render the empty state when there are no rows.
 const effectiveTemplates: MilestoneTemplate[] = templates;

 const filteredTemplates = effectiveTemplates.filter((template) => {
  const matchesSearch =
   (template.templateName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
   (template.description ?? '').toLowerCase().includes(searchTerm.toLowerCase());
  const matchesType = projectTypeFilter === 'all' || template.projectType === projectTypeFilter;
  return matchesSearch && matchesType;
 });

 return (
  <div className="h-screen flex flex-col overflow-hidden">
   <div className="flex-1 overflow-y-auto overflow-x-hidden">
    <div className="px-3 py-2">
     {/* Action Bar */}
     <div className="mb-3">
      <div className="flex items-center justify-end gap-3 mb-2">
       <button
        onClick={() => setShowImportModal(true)}
        className="flex items-center gap-2 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50"
       >
        <Upload className="w-4 h-4" />
        Import Template
       </button>
       <button
        onClick={() => setShowCreateModal(true)}
        className="flex items-center gap-2 px-4 py-2 bg-cyan-600 text-white rounded-lg hover:bg-cyan-700"
       >
        <Plus className="w-4 h-4" />
        Create Template
       </button>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-3">
     <div className="bg-white p-3 rounded-lg shadow-sm border border-gray-200">
      <div className="flex items-center justify-between">
       <div>
        <p className="text-sm text-gray-600">Total Templates</p>
        <p className="text-2xl font-bold text-gray-900 mt-1">{effectiveTemplates.length}</p>
        <p className="text-xs text-green-600 mt-1">{effectiveTemplates.filter(t => t.isActive).length} active</p>
       </div>
       <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center">
        <Flag className="w-6 h-6 text-blue-600" />
       </div>
      </div>
     </div>

     <div className="bg-white p-3 rounded-lg shadow-sm border border-gray-200">
      <div className="flex items-center justify-between">
       <div>
        <p className="text-sm text-gray-600">Total Milestones</p>
        <p className="text-2xl font-bold text-gray-900 mt-1">
         {effectiveTemplates.reduce((sum, t) => sum + (Number(t.totalMilestones) || 0), 0)}
        </p>
        <p className="text-xs text-gray-500 mt-1">Across all templates</p>
       </div>
       <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center">
        <CheckCircle className="w-6 h-6 text-green-600" />
       </div>
      </div>
     </div>

     <div className="bg-white p-3 rounded-lg shadow-sm border border-gray-200">
      <div className="flex items-center justify-between">
       <div>
        <p className="text-sm text-gray-600">Most Used</p>
        <p className="text-lg font-bold text-gray-900 mt-1 truncate">
         {[...effectiveTemplates].sort((a, b) => b.usageCount - a.usageCount)[0]?.templateName.split('-')[0]}
        </p>
        <p className="text-xs text-gray-500 mt-1">
         {[...effectiveTemplates].sort((a, b) => b.usageCount - a.usageCount)[0]?.usageCount} times
        </p>
       </div>
       <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center">
        <TrendingUp className="w-6 h-6 text-purple-600" />
       </div>
      </div>
     </div>

     <div className="bg-white p-3 rounded-lg shadow-sm border border-gray-200">
      <div className="flex items-center justify-between">
       <div>
        <p className="text-sm text-gray-600">Total Usage</p>
        <p className="text-2xl font-bold text-gray-900 mt-1">
         {effectiveTemplates.reduce((sum, t) => sum + (Number(t.usageCount) || 0), 0)}
        </p>
        <p className="text-xs text-gray-500 mt-1">Projects created</p>
       </div>
       <div className="w-12 h-12 bg-cyan-100 rounded-lg flex items-center justify-center">
        <FileText className="w-6 h-6 text-cyan-600" />
       </div>
      </div>
     </div>
    </div>
   </div>

   {/* Filters */}
   <div className="bg-white p-3 rounded-lg shadow-sm border border-gray-200 mb-3">
    <div className="flex flex-col md:flex-row gap-2">
     <div className="flex-1">
      <input
       type="text"
       placeholder="Search templates..."
       value={searchTerm}
       onChange={(e) => setSearchTerm(e.target.value)}
       className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-cyan-500 focus:border-transparent"
      />
     </div>
     <select
      value={projectTypeFilter}
      onChange={(e) => setProjectTypeFilter(e.target.value)}
      className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-cyan-500 focus:border-transparent"
     >
      <option value="all">All Project Types</option>
      <option value="Commercial Kitchen">Commercial Kitchen</option>
      <option value="Cold Room">Cold Room</option>
      <option value="Switchgear">Switchgear</option>
     </select>
    </div>
   </div>

   {/* Templates Grid */}
   <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
    {filteredTemplates.map((template) => (
     <div key={template.id} className="bg-white rounded-lg shadow-sm border border-gray-200 p-3 hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between mb-2">
       <div className="flex-1">
        <h3 className="text-lg font-semibold text-gray-900 mb-2">{template.templateName}</h3>
        <p className="text-sm text-gray-600">{template.description}</p>
       </div>
       <button
        onClick={() => {
         setSelectedTemplate(template);
         setShowDetailModal(true);
        }}
        className="p-2 text-cyan-600 hover:bg-cyan-50 rounded-lg"
       >
        <Eye className="w-4 h-4" />
       </button>
      </div>

      <div className="grid grid-cols-2 gap-2 mb-2">
       <div className="bg-gray-50 rounded-lg p-3">
        <p className="text-xs text-gray-600 mb-1">Project Type</p>
        <p className="text-sm font-medium text-gray-900">{template.projectType}</p>
       </div>
       <div className="bg-gray-50 rounded-lg p-3">
        <p className="text-xs text-gray-600 mb-1">Duration</p>
        <p className="text-sm font-medium text-gray-900 flex items-center gap-1">
         <Clock className="w-3 h-3" /> {template.estimatedDuration}
        </p>
       </div>
      </div>

      <div className="grid grid-cols-3 gap-2 mb-2 text-center">
       <div className="bg-blue-50 rounded-lg p-2">
        <p className="text-lg font-bold text-blue-600">{template.totalMilestones}</p>
        <p className="text-xs text-gray-600">Milestones</p>
       </div>
       <div className="bg-green-50 rounded-lg p-2">
        <p className="text-lg font-bold text-green-600">
         {(template.milestones ?? []).filter(m => m.criticalMilestone).length}
        </p>
        <p className="text-xs text-gray-600">Critical</p>
       </div>
       <div className="bg-purple-50 rounded-lg p-2">
        <p className="text-lg font-bold text-purple-600">{template.usageCount}</p>
        <p className="text-xs text-gray-600">Usage</p>
       </div>
      </div>

      <div className="border-t border-gray-200 pt-4">
       <p className="text-xs text-gray-500 mb-3">
        Last used {dateText(template.lastUsed, 'en-IN')} • Created by {template.createdBy}
       </p>
       <div className="space-y-2">
        <div className="flex gap-2">
         <button
          onClick={() => handleViewDetails(template)}
          className="flex-1 flex items-center justify-center gap-2 px-3 py-2 border border-cyan-600 text-cyan-600 rounded-lg hover:bg-cyan-50 text-sm"
         >
          <Eye className="w-4 h-4" />
          View Details
         </button>
         <button
          onClick={() => handleDuplicate(template)}
          className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm"
          title="Duplicate"
         >
          <Copy className="w-4 h-4 text-gray-600" />
         </button>
         <button
          onClick={() => handleEdit(template)}
          className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm"
          title="Edit"
         >
          <Edit className="w-4 h-4 text-gray-600" />
         </button>
        </div>

        <div className="flex gap-2">
         <button
          onClick={() => handleManageMilestones(template)}
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 border border-gray-300 rounded-lg hover:bg-gray-50 text-xs"
          title="Manage Milestones"
         >
          <Settings className="w-3.5 h-3.5 text-gray-600" />
          <span className="text-gray-700">Milestones</span>
         </button>
         <button
          onClick={() => handleExport(template)}
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 border border-gray-300 rounded-lg hover:bg-gray-50 text-xs"
          title="Export"
         >
          <Download className="w-3.5 h-3.5 text-gray-600" />
          <span className="text-gray-700">Export</span>
         </button>
         <button
          onClick={() => handleDelete(template)}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 border border-red-300 rounded-lg hover:bg-red-50 text-xs"
          title="Delete"
         >
          <Trash2 className="w-3.5 h-3.5 text-red-600" />
         </button>
        </div>
       </div>
      </div>
     </div>
    ))}
   </div>

   {/* All Modals */}
   <CreateMilestoneTemplateModal
    isOpen={showCreateModal}
    onClose={() => setShowCreateModal(false)}
    onCreate={handleCreate}
   />

   <EditMilestoneTemplateModal
    isOpen={showEditModal}
    onClose={() => {
     setShowEditModal(false);
     setSelectedTemplate(null);
    }}
    onSave={handleEditSave}
    template={selectedTemplate}
   />

   <DuplicateMilestoneTemplateModal
    isOpen={showDuplicateModal}
    onClose={() => {
     setShowDuplicateModal(false);
     setSelectedTemplate(null);
    }}
    onDuplicate={handleDuplicateSave}
    template={selectedTemplate}
   />

   <DeleteMilestoneTemplateModal
    isOpen={showDeleteModal}
    onClose={() => {
     setShowDeleteModal(false);
     setSelectedTemplate(null);
    }}
    onDelete={handleDeleteConfirm}
    template={selectedTemplate}
   />

   <ManageMilestonesModal
    isOpen={showManageMilestonesModal}
    onClose={() => {
     setShowManageMilestonesModal(false);
     setSelectedTemplate(null);
    }}
    onSave={handleMilestonesSave}
    template={selectedTemplate}
   />

   <ViewTemplateDetailsModal
    isOpen={showViewDetailsModal}
    onClose={() => {
     setShowViewDetailsModal(false);
     setSelectedTemplate(null);
    }}
    template={selectedTemplate}
   />

   <ExportTemplateModal
    isOpen={showExportModal}
    onClose={() => {
     setShowExportModal(false);
     setSelectedTemplate(null);
    }}
    onExport={handleExportSave}
    template={selectedTemplate}
   />

   <ImportTemplateModal
    isOpen={showImportModal}
    onClose={() => setShowImportModal(false)}
    onImport={handleImport}
   />
    </div>
   </div>
  </div>
 );
}
