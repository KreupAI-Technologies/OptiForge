'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { projectManagementService } from '@/services/ProjectManagementService';
import { exportToCsv } from '@/lib/export';
import { AttachmentsService } from '@/services/attachments.service';
import { listProjectRefs } from '@/services/pm-execution.service';
import { FileText, Folder, Upload, Download, Eye, Trash2, Search, Filter, Calendar, User, Edit, Share2, FolderInput, Lock, Clock, Archive, Tag, FileSearch } from 'lucide-react';
import {
  UploadDocumentModal,
  EditDocumentModal,
  ShareDocumentModal,
  MoveDocumentModal,
  CreateFolderModal,
  SetPermissionsModal,
  VersionHistoryModal,
  BulkDownloadModal,
  FilterDocumentsModal,
  SearchDocumentsModal,
  TagDocumentsModal,
  DeleteDocumentModal,
  PreviewDocumentModal,
  ViewDetailsModal,
} from '@/components/project-management/DocumentsModals';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import Link from 'next/link';
import { openUrl } from '@/lib/safe-url';

interface Document {
  id: string;
  documentNumber: string;
  projectId: string;
  projectName: string;
  documentName: string;
  documentType: 'Drawing' | 'Specification' | 'Report' | 'Certificate' | 'Manual' | 'Contract' | 'Invoice' | 'Photo' | 'Confirmation' | 'Other';
  category: 'Technical' | 'Financial' | 'Legal' | 'Quality' | 'Safety' | 'Operational' | 'Confirmation';
  version: string;
  uploadDate: string;
  uploadedBy: string;
  fileSize: string;
  fileFormat: string;
  status: 'Draft' | 'Under Review' | 'Approved' | 'Superseded' | 'Archived';
  accessLevel: 'Public' | 'Internal' | 'Confidential' | 'Restricted';
  reviewedBy: string;
  approvedBy: string;
  approvalDate: string;
  expiryDate: string;
  tags: string[];
  description: string;
  relatedDocuments: string[];
  attachmentId?: string | null;
  folder?: string | null;
}

export default function DocumentsPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<string>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterProject, setFilterProject] = useState<string>('all');
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [selectedDocument, setSelectedDocument] = useState<Document | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');
  const [activeTab, setActiveTab] = useState<'all' | 'my_approvals'>('all');

  // Modal states
  const [showEditModal, setShowEditModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showMoveModal, setShowMoveModal] = useState(false);
  const [showCreateFolderModal, setShowCreateFolderModal] = useState(false);
  const [showPermissionsModal, setShowPermissionsModal] = useState(false);
  const [showVersionHistoryModal, setShowVersionHistoryModal] = useState(false);
  const [showBulkDownloadModal, setShowBulkDownloadModal] = useState(false);
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showTagModal, setShowTagModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [selectedDocuments, setSelectedDocuments] = useState<Document[]>([]);

 const [mockDocuments, setMockDocuments] = useState<Document[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const loadDocuments = () => {
    projectManagementService.listPmDocuments()
     .then((rows) => {
       if (Array.isArray(rows)) {
         setMockDocuments((rows as unknown as Document[]).map((d) => ({
           ...d,
           documentName: d.documentName || '',
           documentNumber: d.documentNumber || '',
           projectName: d.projectName || '',
           tags: Array.isArray(d.tags) ? d.tags : [],
         })));
       }
     })
     .catch(() => setMockDocuments([]));
  };

  useEffect(() => { loadDocuments(); }, []);

  const runSave = async (fn: () => Promise<unknown>, onDone: () => void) => {
    setSubmitting(true);
    try {
      const result = await fn();
      if (result === null) throw new Error('Request failed');
      loadDocuments();
      onDone();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to save. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const stats = {
    totalDocuments: mockDocuments.length,
    approved: mockDocuments.filter(d => d.status === 'Approved').length,
    pending: mockDocuments.filter(d => d.status === 'Under Review').length,
    draft: mockDocuments.filter(d => d.status === 'Draft').length,
    totalSize: mockDocuments.reduce((sum, d) => {
      return sum + (parseFloat(d.fileSize) || 0);
    }, 0).toFixed(1),
  };

  const filteredDocuments = mockDocuments.filter((doc) => {
    const matchesSearch =
      (doc.documentName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (doc.documentNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (doc.projectName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (doc.tags ?? []).some(tag => tag.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesType = filterType === 'all' || doc.documentType === filterType;
    const matchesStatus = filterStatus === 'all' || doc.status === filterStatus;
    const matchesCategory = filterCategory === 'all' || doc.category === filterCategory;
    const matchesProject = filterProject === 'all' || doc.projectId === filterProject;

    // Tab filtering
    const matchesTab = activeTab === 'all' || (activeTab === 'my_approvals' && doc.status === 'Under Review'); // Mock logic for "My Approvals"

    return matchesSearch && matchesType && matchesStatus && matchesCategory && matchesProject && matchesTab;
  });


  const uniqueProjects = Array.from(new Set(mockDocuments.map(d => d.projectId)));

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Approved':
        return 'bg-green-100 text-green-800';
      case 'Under Review':
        return 'bg-blue-100 text-blue-800';
      case 'Draft':
        return 'bg-yellow-100 text-yellow-800';
      case 'Superseded':
        return 'bg-gray-100 text-gray-800';
      case 'Archived':
        return 'bg-purple-100 text-purple-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'Drawing':
        return '';
      case 'Specification':
        return '';
      case 'Report':
        return '';
      case 'Certificate':
        return '';
      case 'Manual':
        return '';
      case 'Contract':
        return '';
      case 'Invoice':
        return '';
      case 'Photo':
        return '';
      default:
        return '';
    }
  };

  const getAccessLevelColor = (level: string) => {
    switch (level) {
      case 'Public':
        return 'text-green-600';
      case 'Internal':
        return 'text-blue-600';
      case 'Confidential':
        return 'text-orange-600';
      case 'Restricted':
        return 'text-red-600';
      default:
        return 'text-gray-600';
    }
  };

  // Handler functions
  const updateSelectedDoc = (data: any) =>
    projectManagementService.updatePmDocument(String(selectedDocument!.id), data);

  const [projects, setProjects] = useState<Array<{ id: string; name: string }>>([]);
  useEffect(() => {
    listProjectRefs()
      .then((rows) => setProjects(rows))
      .catch(() => setProjects([]));
  }, []);

  const splitTags = (v: unknown): string[] =>
    Array.isArray(v) ? v.map(String) : String(v ?? '').split(',').map((t) => t.trim()).filter(Boolean);

  /** Create the register entry, store the file in the attachments module, link the two. */
  const handleUpload = (data: { name: string; category: string; projectId: string; file: File | null }) => {
    if (!data.file) return;
    const file = data.file;
    const project = projects.find((p) => p.id === data.projectId);
    return runSave(async () => {
      const doc = await projectManagementService.createPmDocument({
        documentName: data.name,
        documentType: data.category,
        projectId: project?.id,
        projectName: project?.name,
        version: '1.0',
        status: 'Draft',
        uploadDate: new Date().toISOString().slice(0, 10),
        fileSize: `${(file.size / 1024 / 1024).toFixed(2)} MB`,
        fileFormat: ((file.name ?? '').split('.').pop() || '').toUpperCase(),
      } as any);
      if (!doc) throw new Error('Could not create the document record.');
      const stored = await AttachmentsService.upload(file, 'pm-document', String((doc as any).id));
      return projectManagementService.updatePmDocument(String((doc as any).id), { attachmentId: stored.id } as any);
    }, () => setShowUploadModal(false));
  };

  const downloadDocument = (doc: Document) => {
    if (!doc.attachmentId) return;
    const link = window.document.createElement('a');
    link.href = AttachmentsService.downloadUrl(doc.attachmentId);
    link.download = doc.documentName;
    link.click();
  };

  const handleExport = () =>
    exportToCsv('documents', filteredDocuments.map((d) => ({
      number: d.documentNumber,
      name: d.documentName,
      project: d.projectName,
      type: d.documentType,
      category: d.category,
      version: d.version,
      status: d.status,
      access: d.accessLevel,
      uploaded: d.uploadDate,
      uploadedBy: d.uploadedBy,
      approvedBy: d.approvedBy,
      tags: (d.tags || []).join('; '),
    })));

  const handleEdit = (data: any) => runSave(
    () => updateSelectedDoc({ documentName: data.name, tags: splitTags(data.tags) } as any),
    () => { setShowEditModal(false); setSelectedDocument(null); },
  );

  /** Share = e-mail the recipient a link to the stored file through the user's mail client. */
  const handleShare = (data: { email: string }) => {
    const doc = selectedDocument;
    if (!doc || !data?.email) return;
    const link = doc.attachmentId ? AttachmentsService.downloadUrl(doc.attachmentId) : '';
    const body = `${doc.documentName} (${doc.documentNumber}, version ${doc.version})${doc.projectName ? ` for ${doc.projectName}` : ''}.${link ? `\n\nDownload: ${link}` : ''}`;
    openUrl(`mailto:${encodeURIComponent(data.email)}?subject=${encodeURIComponent(`Document: ${doc.documentName}`)}&body=${encodeURIComponent(body)}`);
    setShowShareModal(false);
    setSelectedDocument(null);
  };

  const handleMove = (data: any) => runSave(
    () => updateSelectedDoc({ folder: data?.folder || null } as any),
    () => { setShowMoveModal(false); setSelectedDocument(null); },
  );

  const handleCreateFolder = (data: any) => runSave(
    () => projectManagementService.createPmDocument({ documentName: data?.name, documentType: 'Folder', status: 'Draft' } as any),
    () => setShowCreateFolderModal(false),
  );

  const handleSetPermissions = (data: any) => runSave(
    () => updateSelectedDoc({ permissions: data } as any),
    () => { setShowPermissionsModal(false); setSelectedDocument(null); },
  );

  const handleBulkDownload = () => {
    exportToCsv('documents', selectedDocuments as unknown as Record<string, unknown>[]);
    setShowBulkDownloadModal(false);
  };

  const handleFilterDocuments = (data: any) => {
    if (data?.type !== undefined) setFilterType(data.type || 'all');
    if (data?.status !== undefined) setFilterStatus(data.status || 'all');
    if (data?.project !== undefined) setFilterProject(data.project || 'all');
    setShowFilterModal(false);
  };

  const handleSearchDocuments = (data: any) => {
    setSearchQuery(typeof data === 'string' ? data : (data?.query ?? ''));
    setShowSearchModal(false);
  };

  const handleTagDocuments = (data: any) => {
    // Apply the given tags to each selected document.
    return runSave(
      () => Promise.all(
        selectedDocuments.map((d) =>
          projectManagementService.updatePmDocument(String(d.id), {
            tags: Array.from(new Set([...(d.tags || []), ...splitTags(data?.tags ?? data)])),
          } as any),
        ),
      ),
      () => setShowTagModal(false),
    );
  };

  const handleDelete = async () => {
    const doc = selectedDocument;
    if (!doc) {
      setShowDeleteModal(false);
      return;
    }
    try {
      await projectManagementService.deletePmDocument(String(doc.id));
      setMockDocuments(prev => prev.filter(d => d.id !== doc.id));
      setSelectedDocuments(prev => prev.filter(d => d.id !== doc.id));
    } catch (err) {
      alert('Failed to delete document. Please try again.');
    } finally {
      setShowDeleteModal(false);
      setSelectedDocument(null);
    }
  };

  // Helper functions to open modals with context
  const openEditModal = (doc: Document) => {
    setSelectedDocument(doc);
    setShowEditModal(true);
  };

  const openShareModal = (doc: Document) => {
    setSelectedDocument(doc);
    setShowShareModal(true);
  };

  const openMoveModal = (doc: Document) => {
    setSelectedDocument(doc);
    setShowMoveModal(true);
  };

  const openPermissionsModal = (doc: Document) => {
    setSelectedDocument(doc);
    setShowPermissionsModal(true);
  };

  const openVersionHistoryModal = (doc: Document) => {
    setSelectedDocument(doc);
    setShowVersionHistoryModal(true);
  };

  const openPreviewModal = (doc: Document) => {
    setSelectedDocument(doc);
    setShowPreviewModal(true);
  };

  const openDeleteModal = (doc: Document) => {
    setSelectedDocument(doc);
    setShowDeleteModal(true);
  };

  const openDetailsModal = (doc: Document) => {
    setSelectedDocument(doc);
    setShowDetailsModal(true);
  };

  return (
    <div className="w-full h-screen overflow-y-auto overflow-x-hidden">
      <div className="px-3 py-2 space-y-2">
        {/* Professional Header */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex justify-between items-start mb-2">
            <div>
              <h1 className="text-xl font-semibold text-gray-900">Document Management</h1>
              <p className="text-sm text-gray-600 mt-1">Manage and organize all project documents in one place</p>
            </div>
          </div>

          {/* Tabs */}
          <div className="border-b border-gray-200 mb-2">
            <nav className="-mb-px flex space-x-3">
              <button
                onClick={() => setActiveTab('all')}
                className={`${activeTab === 'all'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  } whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm`}
              >
                All Documents
              </button>
              <button
                onClick={() => setActiveTab('my_approvals')}
                className={`${activeTab === 'my_approvals'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  } whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm flex items-center`}
              >
                My Approvals
                <span className="ml-2 bg-red-100 text-red-600 py-0.5 px-1.5 rounded text-xs">
                  {mockDocuments.filter(d => d.status === 'Under Review').length}
                </span>
              </button>
            </nav>
          </div>

          {/* Action Buttons Row */}
          <div className="flex flex-wrap gap-3">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                >
                  <Upload />
                  <span>Upload Document</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56">
                <DropdownMenuLabel>Select Document Type</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/project-management/documents/upload/boq-enhanced" className="cursor-pointer">
                    <FileText className="mr-2 h-4 w-4" />
                    <span>Bill of Quantities (BOQ)</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/project-management/documents/upload/drawings" className="cursor-pointer">
                    <Folder className="mr-2 h-4 w-4" />
                    <span>Drawings & Plans</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/project-management/documents/upload/renders" className="cursor-pointer">
                    <Eye className="mr-2 h-4 w-4" />
                    <span>3D Renders & Visuals</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setShowUploadModal(true)}>
                  <Upload className="mr-2 h-4 w-4" />
                  <span>Other Documents</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              onClick={() => setShowCreateFolderModal(true)}
            >
              <FolderInput />
              <span>Create Folder</span>
            </Button>
            <Button
              onClick={() => setShowSearchModal(true)}
            >
              <FileSearch />
              <span>Advanced Search</span>
            </Button>
            <Button
              onClick={() => setShowFilterModal(true)}
            >
              <Filter />
              <span>Filter</span>
            </Button>
            <Button
              onClick={() => setShowBulkDownloadModal(true)}
            >
              <Archive />
              <span>Bulk Download</span>
            </Button>
            <Button
              onClick={() => setShowTagModal(true)}
            >
              <Tag />
              <span>Tag Selected</span>
            </Button>
            <Button
              variant="outline"
              onClick={handleExport}
            >
              <Download />
              <span>Export</span>
            </Button>
          </div>
        </div>

        {/* Statistics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Total Documents</p>
                <p className="text-xl font-semibold text-gray-900">{stats.totalDocuments}</p>
              </div>
              <FileText className="h-5 w-5 text-blue-600" />
            </div>
          </div>
          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Approved</p>
                <p className="text-xl font-semibold text-green-600">{stats.approved}</p>
              </div>
              <FileText className="h-5 w-5 text-green-600" />
            </div>
          </div>
          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Pending Review</p>
                <p className="text-xl font-semibold text-blue-600">{stats.pending}</p>
              </div>
              <FileText className="h-5 w-5 text-blue-600" />
            </div>
          </div>
          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Draft</p>
                <p className="text-xl font-semibold text-yellow-600">{stats.draft}</p>
              </div>
              <FileText className="h-5 w-5 text-yellow-600" />
            </div>
          </div>
          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Total Size</p>
                <p className="text-xl font-semibold text-purple-600">{stats.totalSize} MB</p>
              </div>
              <Folder className="h-5 w-5 text-purple-600" />
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Search</label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search documents, tags, projects..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Document Type</label>
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Types</option>
                <option value="Drawing">Drawings</option>
                <option value="Specification">Specifications</option>
                <option value="Confirmation">Confirmation</option>
                <option value="Contract">Contracts</option>
                <option value="Report">Reports</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
              <select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Categories</option>
                {[...new Set(mockDocuments.map((d) => d.category).filter(Boolean))].sort().map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Status</option>
                <option value="Draft">Draft</option>
                <option value="Under Review">Under Review</option>
                <option value="Approved">Approved</option>
                <option value="Superseded">Superseded</option>
                <option value="Archived">Archived</option>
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

        {/* View Mode Toggle and Selection Info */}
        <div className="flex justify-between items-center">
          <div>
            {selectedDocuments.length > 0 && (
              <div className="flex items-center gap-3 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
                <span className="text-sm font-medium text-blue-700">
                  {selectedDocuments.length} document{selectedDocuments.length > 1 ? 's' : ''} selected
                </span>
                <button
                  onClick={() => setSelectedDocuments([])}
                  className="text-sm text-blue-600 hover:text-blue-800 underline"
                >
                  Clear selection
                </button>
              </div>
            )}
          </div>
          <div className="flex space-x-2">
            <button
              onClick={() => setViewMode('list')}
              className={`px-3 py-1 rounded ${viewMode === 'list' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'
                }`}
            >
              List View
            </button>
            <button
              onClick={() => setViewMode('grid')}
              className={`px-3 py-1 rounded ${viewMode === 'grid' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'
                }`}
            >
              Grid View
            </button>
          </div>
        </div>

        {/* Documents List View */}
        {viewMode === 'list' && (
          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <div className="overflow-x-auto">
              <DataGrid search={false} emptyText={null}>
                <thead>
                  <tr>
                    <th>
                      <input
                        type="checkbox"
                        checked={selectedDocuments.length === filteredDocuments.length && filteredDocuments.length > 0}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedDocuments(filteredDocuments);
                          } else {
                            setSelectedDocuments([]);
                          }
                        }}
                        className="h-4 w-4 rounded border-gray-300 text-blue-600"
                      />
                    </th>
                    <th>
                      Document
                    </th>
                    <th>
                      Project
                    </th>
                    <th>
                      Type / Category
                    </th>
                    <th>
                      Version / Date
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
                  {filteredDocuments.map((doc) => (
                    <tr key={doc.id} className={`hover:bg-gray-50 ${selectedDocuments.some(d => d.id === doc.id) ? 'bg-blue-50' : ''}`}>
                      <td onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selectedDocuments.some(d => d.id === doc.id)}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            const isChecked = e.target.checked;
                            setSelectedDocuments(prev => {
                              if (isChecked) {
                                return [...prev, doc];
                              } else {
                                return prev.filter(d => d.id !== doc.id);
                              }
                            });
                          }}
                          className="h-4 w-4 rounded border-gray-300 text-blue-600 cursor-pointer"
                        />
                      </td>
                      <td>
                        <div className="flex items-center space-x-3">
                          <span className="text-xl">{getTypeIcon(doc.documentType)}</span>
                          <div>
                            <div className="font-medium text-gray-900">{doc.documentName}</div>
                            <div className="text-xs text-gray-500">{doc.documentNumber}</div>
                            <div className="text-xs text-gray-500">{doc.fileSize} • {doc.fileFormat}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="text-gray-900">{doc.projectId}</div>
                        <div className="text-xs text-gray-500">{doc.projectName}</div>
                      </td>
                      <td>
                        <div className="text-gray-900">{doc.documentType}</div>
                        <div className="text-xs text-gray-500">{doc.category}</div>
                      </td>
                      <td>
                        <div className="text-gray-900">v{doc.version}</div>
                        <div className="text-xs text-gray-500">{doc.uploadDate}</div>
                        <div className="text-xs text-gray-500">by {doc.uploadedBy}</div>
                      </td>
                      <td>
                        <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(doc.status)}`}>
                          {doc.status}
                        </span>
                        <div className={`text-xs mt-1 ${getAccessLevelColor(doc.accessLevel)}`}>
                          {doc.accessLevel}
                        </div>
                      </td>
                      <td>
                        <div className="flex flex-col items-center space-y-2">
                          {/* First row - 5 buttons */}
                          <div className="flex items-center space-x-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => openPreviewModal(doc)}
                              className="h-7 w-7"
                              title="Preview"
                            >
                              <Eye />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => openDetailsModal(doc)}
                              className="h-7 w-7"
                              title="View Details"
                            >
                              <FileText />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => openEditModal(doc)}
                              className="h-7 w-7"
                              title="Edit"
                            >
                              <Edit />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => openShareModal(doc)}
                              className="h-7 w-7"
                              title="Share"
                            >
                              <Share2 />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => downloadDocument(doc)}
                              disabled={!doc.attachmentId}
                              className="h-7 w-7"
                              title={doc.attachmentId ? 'Download' : 'No file uploaded'}
                            >
                              <Download />
                            </Button>
                          </div>
                          {/* Second row - 4 buttons */}
                          <div className="flex items-center space-x-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => openMoveModal(doc)}
                              className="h-7 w-7"
                              title="Move"
                            >
                              <FolderInput />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => openPermissionsModal(doc)}
                              className="h-7 w-7"
                              title="Permissions"
                            >
                              <Lock />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => openVersionHistoryModal(doc)}
                              className="h-7 w-7"
                              title="Version History"
                            >
                              <Clock />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => openDeleteModal(doc)}
                              className="text-red-700 h-7 w-7"
                              title="Delete"
                            >
                              <Trash2 />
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
        )}

        {/* Grid View */}
        {viewMode === 'grid' && (
          <div>
            <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-2">
              {filteredDocuments.map((doc) => (
                <div key={doc.id} className={`bg-white rounded-lg border ${selectedDocuments.some(d => d.id === doc.id) ? 'border-blue-500 bg-blue-50' : 'border-gray-200'} p-3 cursor-pointer relative`}>
                  <div className="absolute top-2 left-2" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={selectedDocuments.some(d => d.id === doc.id)}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => {
                        e.stopPropagation();
                        const isChecked = e.target.checked;
                        setSelectedDocuments(prev => {
                          if (isChecked) {
                            return [...prev, doc];
                          } else {
                            return prev.filter(d => d.id !== doc.id);
                          }
                        });
                      }}
                      className="h-4 w-4 rounded border-gray-300 text-blue-600 cursor-pointer"
                    />
                  </div>
                  <div className="flex flex-col items-center text-center">
                    <span className="text-xl mb-3">{getTypeIcon(doc.documentType)}</span>
                    <h3 className="text-sm font-medium text-gray-900 line-clamp-2 mb-2">{doc.documentName}</h3>
                    <p className="text-xs text-gray-500 mb-2">{doc.documentNumber}</p>
                    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium mb-2 ${getStatusColor(doc.status)}`}>
                      {doc.status}
                    </span>
                    <p className="text-xs text-gray-500">{doc.fileSize} • {doc.fileFormat}</p>
                    <p className="text-xs text-gray-500">v{doc.version}</p>

                    {/* Action Buttons */}
                    <div className="flex flex-col items-center space-y-2 mt-3 w-full">
                      {/* First row - 3 buttons */}
                      <div className="flex items-center space-x-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openPreviewModal(doc)}
                          title="Preview"
                        >
                          <Eye />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => downloadDocument(doc)}
                          disabled={!doc.attachmentId}
                          title={doc.attachmentId ? 'Download' : 'No file uploaded'}
                        >
                          <Download />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openShareModal(doc)}
                          title="Share"
                        >
                          <Share2 />
                        </Button>
                      </div>
                      {/* Second row - 3 buttons */}
                      <div className="flex items-center space-x-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openEditModal(doc)}
                          title="Edit"
                        >
                          <Edit />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openMoveModal(doc)}
                          title="Move"
                        >
                          <FolderInput />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openDeleteModal(doc)}
                          className="text-red-700"
                          title="Delete"
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Pagination for Grid View */}
          </div>
        )}

        {/* All Modals */}
        <UploadDocumentModal
          isOpen={showUploadModal}
          onClose={() => setShowUploadModal(false)}
          onUpload={handleUpload}
          projects={projects}
        />

        <EditDocumentModal
          isOpen={showEditModal}
          onClose={() => setShowEditModal(false)}
          onEdit={handleEdit}
          doc={selectedDocument}
        />

        <ShareDocumentModal
          isOpen={showShareModal}
          onClose={() => setShowShareModal(false)}
          onShare={handleShare}
          doc={selectedDocument}
        />

        <MoveDocumentModal
          isOpen={showMoveModal}
          onClose={() => setShowMoveModal(false)}
          onMove={handleMove}
          doc={selectedDocument}
        />

        <CreateFolderModal
          isOpen={showCreateFolderModal}
          onClose={() => setShowCreateFolderModal(false)}
          onCreate={handleCreateFolder}
        />

        <SetPermissionsModal
          isOpen={showPermissionsModal}
          onClose={() => setShowPermissionsModal(false)}
          onSet={handleSetPermissions}
          doc={selectedDocument}
        />

        <VersionHistoryModal
          isOpen={showVersionHistoryModal}
          onClose={() => setShowVersionHistoryModal(false)}
          doc={selectedDocument}
        />

        <BulkDownloadModal
          isOpen={showBulkDownloadModal}
          onClose={() => setShowBulkDownloadModal(false)}
          onDownload={handleBulkDownload}
          selectedDocs={selectedDocuments}
        />

        <FilterDocumentsModal
          isOpen={showFilterModal}
          onClose={() => setShowFilterModal(false)}
          onApply={handleFilterDocuments}
        />

        <SearchDocumentsModal
          isOpen={showSearchModal}
          onClose={() => setShowSearchModal(false)}
          onSearch={handleSearchDocuments}
        />

        <TagDocumentsModal
          isOpen={showTagModal}
          onClose={() => setShowTagModal(false)}
          onTag={handleTagDocuments}
          selectedDocs={selectedDocuments}
        />

        <DeleteDocumentModal
          isOpen={showDeleteModal}
          onClose={() => setShowDeleteModal(false)}
          onDelete={handleDelete}
          doc={selectedDocument}
        />

        <PreviewDocumentModal
          isOpen={showPreviewModal}
          onClose={() => setShowPreviewModal(false)}
          doc={selectedDocument}
          onShare={(d: Document) => { setShowPreviewModal(false); openShareModal(d); }}
          onEdit={(d: Document) => { setShowPreviewModal(false); openEditModal(d); }}
        />

        <ViewDetailsModal
          isOpen={showDetailsModal}
          onClose={() => setShowDetailsModal(false)}
          doc={selectedDocument}
        />
      </div>
    </div>
  );
}
