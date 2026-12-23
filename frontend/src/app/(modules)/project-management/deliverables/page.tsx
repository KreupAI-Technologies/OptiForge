'use client';

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { exportToCsv } from '@/lib/export';
import { projectManagementService, PmDeliverable } from '@/services/ProjectManagementService';
import {
    Search,
    Plus,
    Package,
    Calendar,
    CheckCircle,
    Clock,
    AlertCircle,
    Eye,
    Edit,
    FileText,
    User,
    Upload,
    History,
    CheckSquare,
    Link2,
    ClipboardCheck,
    Users,
    Download,
    GitBranch,
    Network,
} from 'lucide-react';
import {
    CreateDeliverableModal,
    EditDeliverableModal,
    UploadDocumentModal,
    VersionHistoryModal,
    ReviewApprovalModal,
    LinkToTasksModal,
    QualityChecklistModal,
    DeliverableTimelineModal,
    StakeholderSignOffModal,
    DeliverableTemplatesModal,
    ExportDeliverablesModal,
    DeliverableDependenciesModal,
} from '@/components/project-management/DeliverablesModals';

interface Deliverable {
    id: string;
    deliverableNumber: string;
    deliverableName: string;
    projectNumber: string;
    projectName: string;
    type: 'Equipment' | 'Installation' | 'Documentation' | 'Training' | 'Service';
    description: string;
    assignedTo: string;
    plannedDate: string;
    actualDate?: string;
    status: 'Not Started' | 'In Progress' | 'Completed' | 'Delayed' | 'On Hold';
    progress: number;
    dependencies: string[];
    quantity: number;
    unit: string;
    notes: string;
    qualityChecks: string[];
}

export default function DeliverablesListPage() {
    const [deliverables, setDeliverables] = useState<Deliverable[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);

    const loadDeliverables = async () => {
        try {
            setLoading(true);
            const rows = await projectManagementService.listDeliverables();
            const mapped: Deliverable[] = (Array.isArray(rows) ? rows : []).map((r: PmDeliverable) => ({
                id: r.id,
                deliverableNumber: r.deliverableNumber ?? '',
                deliverableName: r.deliverableName ?? '',
                projectNumber: r.projectNumber ?? '',
                projectName: r.projectName ?? '',
                type: (r.type as Deliverable['type']) ?? 'Documentation',
                description: r.description ?? '',
                assignedTo: r.assignedTo ?? '',
                plannedDate: r.plannedDate ?? '',
                actualDate: r.actualDate,
                status: (r.status as Deliverable['status']) ?? 'Not Started',
                progress: Number(r.progress ?? 0),
                dependencies: Array.isArray(r.dependencies) ? r.dependencies : [],
                quantity: Number(r.quantity ?? 0),
                unit: r.unit ?? '',
                notes: r.notes ?? '',
                qualityChecks: Array.isArray(r.qualityChecks) ? r.qualityChecks : [],
            }));
            setDeliverables(mapped);
        } catch (e) {
            setError('Failed to load deliverables');
            setDeliverables([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { loadDeliverables(); }, []);

    const runSave = async (fn: () => Promise<unknown>, onDone: () => void) => {
        setSubmitting(true);
        try {
            const result = await fn();
            if (result === null) throw new Error('Request failed');
            await loadDeliverables();
            onDone();
        } catch (err) {
            alert(err instanceof Error ? err.message : 'Failed to save. Please try again.');
        } finally {
            setSubmitting(false);
        }
    };

    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('All');
    const [typeFilter, setTypeFilter] = useState('All');
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 10;

    // Modal states
    const [showCreateDeliverable, setShowCreateDeliverable] = useState(false);
    const [showEditDeliverable, setShowEditDeliverable] = useState(false);
    const [showUploadDocument, setShowUploadDocument] = useState(false);
    const [showVersionHistory, setShowVersionHistory] = useState(false);
    const [showReviewApproval, setShowReviewApproval] = useState(false);
    const [showLinkToTasks, setShowLinkToTasks] = useState(false);
    const [showQualityChecklist, setShowQualityChecklist] = useState(false);
    const [showTimeline, setShowTimeline] = useState(false);
    const [showStakeholderSignOff, setShowStakeholderSignOff] = useState(false);
    const [showTemplates, setShowTemplates] = useState(false);
    const [showExport, setShowExport] = useState(false);
    const [showDependencies, setShowDependencies] = useState(false);
    const [selectedDeliverable, setSelectedDeliverable] = useState<Deliverable | null>(null);

    // Calculate statistics
    const stats = {
        total: deliverables.length,
        completed: deliverables.filter(d => d.status === 'Completed').length,
        inProgress: deliverables.filter(d => d.status === 'In Progress').length,
        delayed: deliverables.filter(d => d.status === 'Delayed').length,
        notStarted: deliverables.filter(d => d.status === 'Not Started').length,
    };

    // Filter deliverables
    const filteredDeliverables = deliverables.filter(deliverable => {
        const matchesSearch =
            (deliverable.deliverableName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
            (deliverable.deliverableNumber ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
            (deliverable.projectName ?? '').toLowerCase().includes(searchTerm.toLowerCase());
        const matchesStatus = statusFilter === 'All' || deliverable.status === statusFilter;
        const matchesType = typeFilter === 'All' || deliverable.type === typeFilter;
        return matchesSearch && matchesStatus && matchesType;
    });

    // Pagination
    const totalPages = Math.ceil(filteredDeliverables.length / itemsPerPage);
    const startIndex = (currentPage - 1) * itemsPerPage;
    const paginatedDeliverables = filteredDeliverables.slice(startIndex, startIndex + itemsPerPage);

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'Completed': return 'bg-green-100 text-green-700';
            case 'In Progress': return 'bg-blue-100 text-blue-700';
            case 'Delayed': return 'bg-red-100 text-red-700';
            case 'On Hold': return 'bg-yellow-100 text-yellow-700';
            case 'Not Started': return 'bg-gray-100 text-gray-700';
            default: return 'bg-gray-100 text-gray-700';
        }
    };

    const getStatusIcon = (status: string) => {
        switch (status) {
            case 'Completed': return <CheckCircle className="w-4 h-4" />;
            case 'In Progress': return <Clock className="w-4 h-4" />;
            case 'Delayed': return <AlertCircle className="w-4 h-4" />;
            default: return <Clock className="w-4 h-4" />;
        }
    };

    const formatDate = (dateString: string) => {
        return dateText(dateString, 'en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
        });
    };

    // Modal handlers
    const updateSelected = (data: any) =>
        projectManagementService.updateDeliverable(selectedDeliverable!.id, data);

    const handleCreateDeliverable = (deliverable: any) => runSave(
        () => projectManagementService.createDeliverable(deliverable),
        () => setShowCreateDeliverable(false),
    );

    const handleEditDeliverable = (deliverable: any) => runSave(
        () => updateSelected(deliverable),
        () => { setShowEditDeliverable(false); setSelectedDeliverable(null); },
    );

    const handleReviewApproval = (decision: string, comments: string) => runSave(
        () => updateSelected({ status: decision, notes: comments }),
        () => { setShowReviewApproval(false); setSelectedDeliverable(null); },
    );

    const handleLinkToTasks = (tasks: string[]) => runSave(
        () => updateSelected({ dependencies: tasks }),
        () => { setShowLinkToTasks(false); setSelectedDeliverable(null); },
    );

    const handleQualityChecklist = (checklist: any) => runSave(
        () => updateSelected(checklist),
        () => { setShowQualityChecklist(false); setSelectedDeliverable(null); },
    );

    const handleStakeholderSignOff = (signOff: any) => runSave(
        () => updateSelected(signOff),
        () => { setShowStakeholderSignOff(false); setSelectedDeliverable(null); },
    );

    const handleApplyTemplate = (template: any) => runSave(
        () => projectManagementService.createDeliverable(template),
        () => setShowTemplates(false),
    );

    const handleExport = (_format: string) => {
        exportToCsv('deliverables', filteredDeliverables as unknown as Record<string, unknown>[]);
        setShowExport(false);
    };

    const handleDependencies = (dependencies: any) => runSave(
        () => updateSelected({ dependencies }),
        () => { setShowDependencies(false); setSelectedDeliverable(null); },
    );

    const openEditModal = (deliverable: Deliverable) => {
        setSelectedDeliverable(deliverable);
        setShowEditDeliverable(true);
    };

    const openUploadModal = (deliverable: Deliverable) => {
        setSelectedDeliverable(deliverable);
        setShowUploadDocument(true);
    };

    const openReviewModal = (deliverable: Deliverable) => {
        setSelectedDeliverable(deliverable);
        setShowReviewApproval(true);
    };

    const openLinkTasksModal = (deliverable: Deliverable) => {
        setSelectedDeliverable(deliverable);
        setShowLinkToTasks(true);
    };

    const openQualityModal = (deliverable: Deliverable) => {
        setSelectedDeliverable(deliverable);
        setShowQualityChecklist(true);
    };

    const openTimelineModal = (deliverable: Deliverable) => {
        setSelectedDeliverable(deliverable);
        setShowTimeline(true);
    };

    const openVersionHistoryModal = (deliverable: Deliverable) => {
        setSelectedDeliverable(deliverable);
        setShowVersionHistory(true);
    };

    const openDependenciesModal = (deliverable: Deliverable) => {
        setSelectedDeliverable(deliverable);
        setShowDependencies(true);
    };

    return (
        <div className="w-full h-screen overflow-y-auto overflow-x-hidden">
            <div className="px-3 py-2 space-y-2">
                {loading && (
                    <div className="text-sm text-gray-500">Loading deliverables…</div>
                )}
                {error && (
                    <div className="text-sm text-red-600">{error}</div>
                )}
                {/* Header Actions */}
                <div className="flex justify-between mb-2">
                    <div className="flex gap-2">
                        <Button
                            variant="outline"
                            onClick={() => setShowTemplates(true)}
                        >
                            <FileText />
                            Templates
                        </Button>
                        <Button
                            variant="outline"
                            onClick={() => setShowExport(true)}
                        >
                            <Download />
                            Export
                        </Button>
                    </div>
                    <Button
                        onClick={() => setShowCreateDeliverable(true)}
                    >
                        <Plus />
                        Add Deliverable
                    </Button>
                </div>

                {/* Statistics Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-2">
                    <div className="bg-white rounded-lg border border-gray-200 p-3">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-gray-600">Total</p>
                                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.total}</p>
                            </div>
                            <Package className="w-5 h-5 text-gray-400" />
                        </div>
                    </div>

                    <div className="bg-white rounded-lg border border-gray-200 p-3">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-gray-600">Completed</p>
                                <p className="text-xl font-semibold text-green-900 mt-1">{stats.completed}</p>
                            </div>
                            <CheckCircle className="w-5 h-5 text-green-600" />
                        </div>
                    </div>

                    <div className="bg-white rounded-lg border border-gray-200 p-3">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-gray-600">In Progress</p>
                                <p className="text-xl font-semibold text-blue-900 mt-1">{stats.inProgress}</p>
                            </div>
                            <Clock className="w-5 h-5 text-blue-600" />
                        </div>
                    </div>

                    <div className="bg-white rounded-lg border border-gray-200 p-3">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-gray-600">Delayed</p>
                                <p className="text-xl font-semibold text-red-900 mt-1">{stats.delayed}</p>
                            </div>
                            <AlertCircle className="w-5 h-5 text-red-600" />
                        </div>
                    </div>

                    <div className="bg-white rounded-lg border border-gray-200 p-3">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-gray-600">Not Started</p>
                                <p className="text-xl font-semibold text-gray-600 mt-1">{stats.notStarted}</p>
                            </div>
                            <Clock className="w-5 h-5 text-gray-400" />
                        </div>
                    </div>
                </div>

                {/* Filters */}
                <div className="bg-white rounded-lg border border-gray-200 p-3">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
                        {/* Search */}
                        <div className="lg:col-span-2">
                            <div className="relative">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                                <input
                                    type="text"
                                    placeholder="Search deliverables..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                                />
                            </div>
                        </div>

                        {/* Status Filter */}
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="h-8 rounded border border-gray-300 px-2 text-sm"
                        >
                            <option value="All">All Status</option>
                            <option value="Not Started">Not Started</option>
                            <option value="In Progress">In Progress</option>
                            <option value="Completed">Completed</option>
                            <option value="Delayed">Delayed</option>
                            <option value="On Hold">On Hold</option>
                        </select>

                        {/* Type Filter */}
                        <select
                            value={typeFilter}
                            onChange={(e) => setTypeFilter(e.target.value)}
                            className="h-8 rounded border border-gray-300 px-2 text-sm"
                        >
                            <option value="All">All Types</option>
                            <option value="Equipment">Equipment</option>
                            <option value="Installation">Installation</option>
                            <option value="Documentation">Documentation</option>
                            <option value="Training">Training</option>
                            <option value="Service">Service</option>
                        </select>
                    </div>
                </div>

                {/* Deliverables List */}
                <div className="bg-white rounded-lg border border-gray-200">
                    <div className="divide-y divide-gray-200">
                        {paginatedDeliverables.map((deliverable) => (
                            <div key={deliverable.id} className="p-3 hover:bg-gray-50 transition-colors">
                                <div className="flex items-start justify-between">
                                    <div className="flex items-start gap-2 flex-1">
                                        {/* Icon */}
                                        <div className="flex-shrink-0 text-gray-400">
                                            <Package className="h-4 w-4" />
                                        </div>

                                        {/* Details */}
                                        <div className="flex-1">
                                            <div className="flex items-center gap-3 mb-2">
                                                <h3 className="text-sm font-semibold text-gray-900">
                                                    {deliverable.deliverableName}
                                                </h3>
                                                <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(deliverable.status)}`}>
                                                    {getStatusIcon(deliverable.status)}
                                                    {deliverable.status}
                                                </span>
                                                <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded">
                                                    {deliverable.type}
                                                </span>
                                            </div>

                                            <p className="text-sm text-gray-600 mb-2">{deliverable.description}</p>

                                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 mb-2">
                                                <div>
                                                    <p className="text-xs text-gray-500">Deliverable #</p>
                                                    <p className="text-sm font-medium text-gray-900">{deliverable.deliverableNumber}</p>
                                                </div>
                                                <div>
                                                    <p className="text-xs text-gray-500">Project</p>
                                                    <p className="text-sm font-medium text-gray-900">{deliverable.projectNumber}</p>
                                                    <p className="text-xs text-gray-500">{deliverable.projectName}</p>
                                                </div>
                                                <div>
                                                    <p className="text-xs text-gray-500">Assigned To</p>
                                                    <div className="flex items-center gap-1 mt-1">
                                                        <User className="w-3 h-3 text-gray-400" />
                                                        <p className="text-sm font-medium text-gray-900">{deliverable.assignedTo}</p>
                                                    </div>
                                                </div>
                                                <div>
                                                    <p className="text-xs text-gray-500">Quantity</p>
                                                    <p className="text-sm font-medium text-gray-900">
                                                        {deliverable.quantity} {deliverable.unit}
                                                    </p>
                                                </div>
                                            </div>

                                            {/* Progress Bar */}
                                            <div className="mb-2">
                                                <div className="flex items-center justify-between mb-1">
                                                    <span className="text-xs text-gray-600">Progress</span>
                                                    <span className="text-xs font-medium text-gray-900">{deliverable.progress}%</span>
                                                </div>
                                                <div className="w-full bg-gray-200 rounded-full h-2">
                                                    <div
                                                        className="bg-blue-600 h-2 rounded-full"
                                                        style={{ width: `${deliverable.progress}%` }}
                                                    ></div>
                                                </div>
                                            </div>

                                            {/* Timeline */}
                                            <div className="flex items-center gap-3 text-sm">
                                                <div className="flex items-center gap-2">
                                                    <Calendar className="w-4 h-4 text-gray-400" />
                                                    <span className="text-gray-600">Planned:</span>
                                                    <span className="font-medium text-gray-900">{formatDate(deliverable.plannedDate)}</span>
                                                </div>
                                                {deliverable.actualDate && (
                                                    <div className="flex items-center gap-2">
                                                        <CheckCircle className="w-4 h-4 text-green-600" />
                                                        <span className="text-gray-600">Actual:</span>
                                                        <span className="font-medium text-green-900">{formatDate(deliverable.actualDate)}</span>
                                                    </div>
                                                )}
                                            </div>

                                            {/* Dependencies */}
                                            {(deliverable.dependencies ?? []).length > 0 && (
                                                <div className="mt-2">
                                                    <span className="text-xs text-gray-500">Dependencies: </span>
                                                    <span className="text-xs text-blue-600">{(deliverable.dependencies ?? []).join(', ')}</span>
                                                </div>
                                            )}

                                            {/* Notes */}
                                            {deliverable.notes && (
                                                <div className="mt-2 text-sm text-gray-600 italic">
                                                    Note: {deliverable.notes}
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Actions */}
                                    <div className="flex flex-col gap-2 ml-4">
                                        <div className="flex items-center gap-2">
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => openTimelineModal(deliverable)}
                                                title="View Timeline"
                                            >
                                                <GitBranch />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => openEditModal(deliverable)}
                                                title="Edit Deliverable"
                                            >
                                                <Edit />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => openUploadModal(deliverable)}
                                                title="Upload Document"
                                            >
                                                <Upload />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => openVersionHistoryModal(deliverable)}
                                                title="Version History"
                                            >
                                                <History />
                                            </Button>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => openReviewModal(deliverable)}
                                                title="Review & Approval"
                                            >
                                                <CheckCircle />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => openLinkTasksModal(deliverable)}
                                                title="Link to Tasks"
                                            >
                                                <Link2 />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => openQualityModal(deliverable)}
                                                title="Quality Checklist"
                                            >
                                                <ClipboardCheck />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => openDependenciesModal(deliverable)}
                                                title="Dependencies"
                                            >
                                                <Network />
                                            </Button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* Pagination */}
                    <div className="bg-gray-50 px-3 py-2 border-t border-gray-200 flex items-center justify-between">
                        <div className="text-sm text-gray-700">
                            Showing {startIndex + 1} to {Math.min(startIndex + itemsPerPage, filteredDeliverables.length)} of{' '}
                            {filteredDeliverables.length} deliverables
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

                {/* Modals */}
                <CreateDeliverableModal
                    isOpen={showCreateDeliverable}
                    onClose={() => setShowCreateDeliverable(false)}
                    onCreate={handleCreateDeliverable}
                />

                {selectedDeliverable && (
                    <>
                        <EditDeliverableModal
                            isOpen={showEditDeliverable}
                            onClose={() => {
                                setShowEditDeliverable(false);
                                setSelectedDeliverable(null);
                            }}
                            deliverable={selectedDeliverable}
                            onSave={handleEditDeliverable}
                        />

                        <UploadDocumentModal
                            isOpen={showUploadDocument}
                            onClose={() => {
                                setShowUploadDocument(false);
                                setSelectedDeliverable(null);
                            }}
                            deliverable={selectedDeliverable}
                        />

                        <VersionHistoryModal
                            isOpen={showVersionHistory}
                            onClose={() => {
                                setShowVersionHistory(false);
                                setSelectedDeliverable(null);
                            }}
                            deliverable={selectedDeliverable}
                        />

                        <ReviewApprovalModal
                            isOpen={showReviewApproval}
                            onClose={() => {
                                setShowReviewApproval(false);
                                setSelectedDeliverable(null);
                            }}
                            deliverable={selectedDeliverable}
                            onSubmit={handleReviewApproval}
                        />

                        <LinkToTasksModal
                            key={selectedDeliverable?.id}
                            isOpen={showLinkToTasks}
                            onClose={() => {
                                setShowLinkToTasks(false);
                                setSelectedDeliverable(null);
                            }}
                            deliverable={selectedDeliverable}
                            onLink={handleLinkToTasks}
                        />

                        <QualityChecklistModal
                            key={selectedDeliverable?.id}
                            isOpen={showQualityChecklist}
                            onClose={() => {
                                setShowQualityChecklist(false);
                                setSelectedDeliverable(null);
                            }}
                            deliverable={selectedDeliverable}
                            onSave={handleQualityChecklist}
                        />

                        <DeliverableTimelineModal
                            isOpen={showTimeline}
                            onClose={() => {
                                setShowTimeline(false);
                                setSelectedDeliverable(null);
                            }}
                            deliverable={selectedDeliverable}
                        />

                        <StakeholderSignOffModal
                            isOpen={showStakeholderSignOff}
                            onClose={() => {
                                setShowStakeholderSignOff(false);
                                setSelectedDeliverable(null);
                            }}
                            deliverable={selectedDeliverable}
                            onSubmit={handleStakeholderSignOff}
                        />

                        <DeliverableDependenciesModal
                            isOpen={showDependencies}
                            onClose={() => {
                                setShowDependencies(false);
                                setSelectedDeliverable(null);
                            }}
                            deliverable={selectedDeliverable}
                            onSave={handleDependencies}
                        />
                    </>
                )}

                <DeliverableTemplatesModal
                    isOpen={showTemplates}
                    onClose={() => setShowTemplates(false)}
                    onApply={handleApplyTemplate}
                />

                <ExportDeliverablesModal
                    isOpen={showExport}
                    onClose={() => setShowExport(false)}
                    deliverables={filteredDeliverables}
                    onExport={handleExport}
                />
            </div>
        </div>
    );
}
