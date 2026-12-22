'use client';

export const dynamic = 'force-dynamic';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import {
    AlertTriangle,
    CheckCircle,
    Clock,
    Camera,
    User,
    Calendar,
    ArrowLeft,
    Package,
    Wrench,
    XCircle,
    FolderKanban,
    Search,
    Building2,
    Loader2,
    Plus,
} from 'lucide-react';
import { projectManagementService } from '@/services/ProjectManagementService';
import { defectService } from '@/services/defect.service';
import { QualityService } from '@/services/quality.service';

interface ProjectInfo {
    id: string;
    name: string;
    clientName: string;
    status: string;
}

interface Defect {
    id: string;
    woNumber: string;
    productName: string;
    defectType: 'Dimensional' | 'Surface' | 'Assembly' | 'Material' | 'Functional';
    severity: 'Critical' | 'Major' | 'Minor';
    status: 'Reported' | 'Under Review' | 'Rework Assigned' | 'Resolved';
    reportedBy: string;
    reportedDate: string;
    description: string;
    reworkAssignedTo?: string;
}

// Map raw NCR severity/status enums to the page's display labels.
const SEVERITY_MAP: Record<string, Defect['severity']> = {
    critical: 'Critical',
    major: 'Major',
    minor: 'Minor',
};

const STATUS_MAP: Record<string, Defect['status']> = {
    draft: 'Reported',
    open: 'Reported',
    reported: 'Reported',
    under_review: 'Under Review',
    investigation: 'Under Review',
    rework: 'Rework Assigned',
    rework_assigned: 'Rework Assigned',
    disposition: 'Rework Assigned',
    closed: 'Resolved',
    resolved: 'Resolved',
    verified: 'Resolved',
};

const DEFECT_TYPE_MAP: Record<string, Defect['defectType']> = {
    dimensional: 'Dimensional',
    surface: 'Surface',
    assembly: 'Assembly',
    material: 'Material',
    functional: 'Functional',
    product: 'Material',
    process: 'Functional',
};

export default function DefectManagementPage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { toast } = useToast();

    // Project selection state
    const [projects, setProjects] = useState<ProjectInfo[]>([]);
    const [selectedProject, setSelectedProject] = useState<ProjectInfo | null>(null);
    const [projectsLoading, setProjectsLoading] = useState(true);
    const [projectSearch, setProjectSearch] = useState('');

    // Defects state
    const [defects, setDefects] = useState<Defect[]>([]);
    const [filterSeverity, setFilterSeverity] = useState<string>('all');
    const [filterStatus, setFilterStatus] = useState<string>('all');
    const [loading, setLoading] = useState(false);
    const [refreshKey, setRefreshKey] = useState(0);

    // Send-to-rework dialog
    const [reworkTarget, setReworkTarget] = useState<Defect | null>(null);
    const [reworkForm, setReworkForm] = useState({ assignedTo: '', priority: 'Medium' as 'High' | 'Medium' | 'Low', notes: '' });
    const [reworkSaving, setReworkSaving] = useState(false);

    const sendToRework = async () => {
        if (!reworkTarget || !selectedProject) return;
        setReworkSaving(true);
        try {
            const item = await QualityService.createReworkItem({
                component: reworkTarget.productName,
                defectId: reworkTarget.id,
                projectId: selectedProject.id,
                defectType: reworkTarget.defectType,
                priority: reworkForm.priority,
                assignedTo: (reworkForm.assignedTo ?? '').trim() || undefined,
                notes: (reworkForm.notes ?? '').trim() || reworkTarget.description,
            });
            toast({ title: 'Sent to rework', description: `${item.reworkCode ?? 'Rework item'} raised for ${reworkTarget.woNumber}.` });
            setReworkTarget(null);
            setRefreshKey((k) => k + 1);
        } catch (error) {
            toast({ title: 'Error', description: error instanceof Error ? error.message : 'Failed to raise rework', variant: 'destructive' });
        } finally {
            setReworkSaving(false);
        }
    };

    // Create dialog state
    const [createOpen, setCreateOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [form, setForm] = useState({
        title: '',
        description: '',
        severity: 'Major',
        ncrType: 'Product',
        reportedByName: '',
    });

    const resetForm = () =>
        setForm({ title: '', description: '', severity: 'Major', ncrType: 'Product', reportedByName: '' });

    const handleCreate = async () => {
        if (!form.title.trim() || !form.description.trim()) {
            toast({ title: 'Missing fields', description: 'Title and description are required.', variant: 'destructive' });
            return;
        }
        setSubmitting(true);
        try {
            await defectService.create({
                title: (form.title ?? '').trim(),
                description: (form.description ?? '').trim(),
                severity: form.severity,
                ncrType: form.ncrType,
                reportedByName: (form.reportedByName ?? '').trim() || undefined,
            });
            toast({ title: 'Defect Created', description: `${form.title} was created successfully.` });
            setCreateOpen(false);
            resetForm();
            setRefreshKey((k) => k + 1);
        } catch (error) {
            console.error('Failed to create defect:', error);
            toast({ title: 'Error', description: 'Failed to create defect', variant: 'destructive' });
        } finally {
            setSubmitting(false);
        }
    };

    // Load projects
    useEffect(() => {
        const loadProjects = async () => {
            try {
                const allProjects = await projectManagementService.getProjects();
                const projectInfos: ProjectInfo[] = allProjects.map((p: any) => ({
                    id: p.id,
                    name: p.projectName || p.name || `Project ${p.id}`,
                    clientName: p.clientName || p.customer || 'Unknown Client',
                    status: p.status || 'active',
                }));
                setProjects(projectInfos);

                // Check URL for project parameter
                const projectId = searchParams.get('projectId');
                if (projectId) {
                    const found = projectInfos.find(p => p.id === projectId);
                    if (found) {
                        setSelectedProject(found);
                    }
                }
            } catch (error) {
                console.error('Failed to load projects:', error);
                toast({ title: 'Error', description: 'Failed to load projects', variant: 'destructive' });
            } finally {
                setProjectsLoading(false);
            }
        };
        loadProjects();
    }, [searchParams, toast]);

    // Load defects (non-conformance records) when a project is selected.
    useEffect(() => {
        if (!selectedProject) return;
        let cancelled = false;
        const loadDefects = async () => {
            setLoading(true);
            try {
                // Backend returns raw NCR ORM rows; map to the page's Defect model.
                const [raw, rework] = await Promise.all([
                    defectService.getAllDefects() as Promise<any[]>,
                    QualityService.getReworkItems().catch(() => []),
                ]);
                const reworkByDefect = new Map<string, string>();
                for (const r of rework) {
                    if (r.defectId) reworkByDefect.set(r.defectId, `${r.assignedTo || 'Unassigned'} (${r.reworkCode ?? ''} ${r.status ?? ''})`.trim());
                }
                const mapped: Defect[] = raw.map((n) => ({
                    id: String(n.id ?? n.ncrNumber ?? ''),
                    woNumber: n.workOrderNumber ?? n.ncrNumber ?? '—',
                    productName: n.itemName ?? n.itemCode ?? n.title ?? 'Unknown Item',
                    defectType: DEFECT_TYPE_MAP[String(n.ncrType ?? '').toLowerCase()] ?? 'Material',
                    severity: SEVERITY_MAP[String(n.severity ?? '').toLowerCase()] ?? 'Minor',
                    status: STATUS_MAP[String(n.status ?? '').toLowerCase()] ?? 'Reported',
                    reportedBy: n.reportedByName ?? 'Unknown',
                    reportedDate: n.reportedDate
                        ? String(n.reportedDate).slice(0, 10)
                        : '',
                    description: n.description ?? n.title ?? '',
                    reworkAssignedTo: reworkByDefect.get(String(n.id)),
                }));
                if (!cancelled) setDefects(mapped);
            } catch (error) {
                console.error('Failed to load defects:', error);
                if (!cancelled) {
                    setDefects([]);
                    toast({ title: 'Error', description: 'Failed to load defects', variant: 'destructive' });
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        };
        loadDefects();
        return () => {
            cancelled = true;
        };
    }, [selectedProject, toast, refreshKey]);

    const handleProjectSelect = (project: ProjectInfo) => {
        setSelectedProject(project);
        router.push(`/quality/defects?projectId=${project.id}`);
        toast({ title: 'Project Selected', description: `Viewing defects for ${project.name}` });
    };

    const filteredProjects = projects.filter(p =>
        (p.name ?? '').toLowerCase().includes(projectSearch.toLowerCase()) ||
        (p.clientName ?? '').toLowerCase().includes(projectSearch.toLowerCase())
    );

    const filteredDefects = defects.filter((defect) => {
        const matchesSeverity = filterSeverity === 'all' || defect.severity === filterSeverity;
        const matchesStatus = filterStatus === 'all' || defect.status === filterStatus;
        return matchesSeverity && matchesStatus;
    });

    const getSeverityColor = (severity: string) => {
        switch (severity) {
            case 'Critical':
                return 'bg-red-100 text-red-800 border-red-300';
            case 'Major':
                return 'bg-orange-100 text-orange-800 border-orange-300';
            case 'Minor':
                return 'bg-yellow-100 text-yellow-800 border-yellow-300';
            default:
                return 'bg-gray-100 text-gray-800 border-gray-300';
        }
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'Resolved':
                return 'bg-green-100 text-green-800 border-green-300';
            case 'Rework Assigned':
                return 'bg-blue-100 text-blue-800 border-blue-300';
            case 'Under Review':
                return 'bg-yellow-100 text-yellow-800 border-yellow-300';
            case 'Reported':
                return 'bg-gray-100 text-gray-800 border-gray-300';
            default:
                return 'bg-gray-100 text-gray-800 border-gray-300';
        }
    };

    const stats = {
        total: defects.length,
        critical: defects.filter((d) => d.severity === 'Critical').length,
        resolved: defects.filter((d) => d.status === 'Resolved').length,
        pending: defects.filter((d) => d.status !== 'Resolved').length,
    };

    // Project selection view
    if (!selectedProject) {
        return (
            <div className="w-full h-screen overflow-y-auto bg-gray-50">
                <div className="px-3 py-2 space-y-3">
                    {/* Header */}
                    <div className="bg-white rounded-lg border p-3">
                        <div className="flex items-center gap-2">
                            <div className="p-2 bg-blue-100 rounded-lg">
                                <AlertTriangle className="w-6 h-6 text-blue-600" />
                            </div>
                            <div>
                                <h1 className="text-3xl font-bold text-gray-900">Defect Management & Rework</h1>
                                <p className="text-sm text-gray-600 mt-1">Select a project to view defects</p>
                            </div>
                        </div>
                    </div>

                    {/* Search */}
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                        <input
                            type="text"
                            placeholder="Search projects..."
                            className="w-full pl-10 pr-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            value={projectSearch}
                            onChange={(e) => setProjectSearch(e.target.value)}
                        />
                    </div>

                    {/* Projects Grid */}
                    {projectsLoading ? (
                        <div className="flex items-center justify-center py-12">
                            <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
                            <span className="ml-2 text-gray-600">Loading projects...</span>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                            {filteredProjects.map((project) => (
                                <Card key={project.id} className="hover:shadow-lg transition-shadow cursor-pointer border-2 hover:border-blue-300" onClick={() => handleProjectSelect(project)}>
                                    <CardHeader className="pb-2">
                                        <div className="flex items-start justify-between">
                                            <div className="flex items-center gap-2">
                                                <FolderKanban className="h-5 w-5 text-blue-600" />
                                                <CardTitle className="text-lg">{project.name}</CardTitle>
                                            </div>
                                            <Badge variant="outline" className="capitalize">{project.status}</Badge>
                                        </div>
                                    </CardHeader>
                                    <CardContent className="pb-2">
                                        <div className="flex items-center gap-2 text-sm text-gray-600">
                                            <Building2 className="h-4 w-4" />
                                            <span>{project.clientName}</span>
                                        </div>
                                    </CardContent>
                                    <CardFooter>
                                        <Button onClick={(e) => { e.stopPropagation(); handleProjectSelect(project); }} className="w-full bg-blue-600 hover:bg-blue-700">
                                            Select Project
                                        </Button>
                                    </CardFooter>
                                </Card>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        );
    }

    // Defects view
    return (
        <div className="w-full h-screen overflow-y-auto bg-gray-50">
            <div className="px-3 py-2 space-y-3">
                {/* Header */}
                <div className="bg-white rounded-lg border p-3">
                    <div className="flex items-center gap-2">
                        <button onClick={() => setSelectedProject(null)} className="p-2 hover:bg-gray-100 rounded-lg">
                            <ArrowLeft className="w-5 h-5" />
                        </button>
                        <div className="flex-1">
                            <h1 className="text-3xl font-bold text-gray-900">Defect Management & Rework</h1>
                            <p className="text-sm text-gray-600 mt-1">{selectedProject.name} • {selectedProject.clientName}</p>
                        </div>
                        <div className="flex gap-2">
                            <Button variant="outline" onClick={() => setSelectedProject(null)}>
                                <FolderKanban className="w-4 h-4 mr-2" />
                                Change Project
                            </Button>
                            <Button className="bg-blue-600 hover:bg-blue-700" onClick={() => setCreateOpen(true)}>
                                <Plus className="w-4 h-4 mr-2" />
                                Create Defect
                            </Button>
                        </div>
                    </div>
                </div>

                {loading ? (
                    <div className="flex items-center justify-center py-12">
                        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
                        <span className="ml-2 text-gray-600">Loading defects...</span>
                    </div>
                ) : (
                    <>
                        {/* Stats */}
                        <div className="grid grid-cols-4 gap-2">
                            <div className="bg-white p-3 rounded-lg border">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-sm text-gray-600">Total Defects</p>
                                        <p className="text-2xl font-bold">{stats.total}</p>
                                    </div>
                                    <AlertTriangle className="w-8 h-8 text-gray-600" />
                                </div>
                            </div>
                            <div className="bg-white p-3 rounded-lg border">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-sm text-red-600">Critical</p>
                                        <p className="text-2xl font-bold text-red-900">{stats.critical}</p>
                                    </div>
                                    <XCircle className="w-8 h-8 text-red-600" />
                                </div>
                            </div>
                            <div className="bg-white p-3 rounded-lg border">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-sm text-green-600">Resolved</p>
                                        <p className="text-2xl font-bold text-green-900">{stats.resolved}</p>
                                    </div>
                                    <CheckCircle className="w-8 h-8 text-green-600" />
                                </div>
                            </div>
                            <div className="bg-white p-3 rounded-lg border">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-sm text-yellow-600">Pending</p>
                                        <p className="text-2xl font-bold text-yellow-900">{stats.pending}</p>
                                    </div>
                                    <Clock className="w-8 h-8 text-yellow-600" />
                                </div>
                            </div>
                        </div>

                        {/* Filters */}
                        <div className="bg-white rounded-lg border p-3">
                            <div className="flex gap-2">
                                <select value={filterSeverity} onChange={(e) => setFilterSeverity(e.target.value)} className="px-4 py-2 border rounded-lg">
                                    <option value="all">All Severity</option>
                                    <option value="Critical">❌ Critical</option>
                                    <option value="Major">⚠️ Major</option>
                                    <option value="Minor">⚡ Minor</option>
                                </select>
                                <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="px-4 py-2 border rounded-lg">
                                    <option value="all">All Status</option>
                                    <option value="Reported">Reported</option>
                                    <option value="Under Review">Under Review</option>
                                    <option value="Rework Assigned">Rework Assigned</option>
                                    <option value="Resolved">Resolved</option>
                                </select>
                            </div>
                        </div>

                        {/* Defects List */}
                        <div className="grid gap-2">
                            {filteredDefects.map((defect) => (
                                <div key={defect.id} className="bg-white rounded-lg border p-3 hover:shadow-lg transition">
                                    <div className="flex items-start gap-2">
                                        <div className={`w-16 h-16 rounded-lg ${defect.severity === 'Critical' ? 'bg-red-500' : defect.severity === 'Major' ? 'bg-orange-500' : 'bg-yellow-500'} flex items-center justify-center`}>
                                            <AlertTriangle className="w-8 h-8 text-white" />
                                        </div>
                                        <div className="flex-1">
                                            <div className="flex items-start justify-between mb-3">
                                                <div>
                                                    <h3 className="text-xl font-bold">{defect.defectType} Defect</h3>
                                                    <p className="text-sm text-gray-600">{defect.woNumber} - {defect.productName}</p>
                                                </div>
                                                <div className="flex gap-2">
                                                    <span className={`px-3 py-1 text-xs font-medium rounded-full border ${getSeverityColor(defect.severity)}`}>
                                                        {defect.severity}
                                                    </span>
                                                    <span className={`px-3 py-1 text-xs font-medium rounded-full border ${getStatusColor(defect.status)}`}>
                                                        {defect.status}
                                                    </span>
                                                </div>
                                            </div>
                                            <div className="grid grid-cols-4 gap-2 mb-3 text-sm">
                                                <div>
                                                    <p className="text-xs text-gray-500">Reported By</p>
                                                    <p className="font-medium flex items-center gap-1">
                                                        <User className="w-3 h-3" />
                                                        {defect.reportedBy}
                                                    </p>
                                                </div>
                                                <div>
                                                    <p className="text-xs text-gray-500">Date</p>
                                                    <p className="font-medium flex items-center gap-1">
                                                        <Calendar className="w-3 h-3" />
                                                        {defect.reportedDate}
                                                    </p>
                                                </div>
                                                <div>
                                                    <p className="text-xs text-gray-500">Rework Team</p>
                                                    <p className="font-medium">
                                                        {defect.reworkAssignedTo || <span className="text-gray-500">Not assigned</span>}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="bg-blue-50 border border-blue-200 rounded p-2 text-sm text-blue-800">
                                                <strong>Description:</strong> {defect.description}
                                            </div>
                                            {!defect.reworkAssignedTo && (
                                                <div className="flex justify-end mt-3">
                                                    <Button size="sm" variant="outline" onClick={() => { setReworkTarget(defect); setReworkForm({ assignedTo: '', priority: defect.severity === 'Critical' ? 'High' : 'Medium', notes: '' }); }}>
                                                        Send to Rework
                                                    </Button>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>

                        {filteredDefects.length === 0 && (
                            <div className="bg-white rounded-lg border p-12 text-center text-gray-500">
                                No defects found for this project.
                            </div>
                        )}
                    </>
                )}
            </div>

            {/* Send to Rework Dialog */}
            <Dialog open={!!reworkTarget} onOpenChange={(open) => { if (!open) setReworkTarget(null); }}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Send to Rework</DialogTitle>
                        <DialogDescription>{reworkTarget?.defectType} defect on {reworkTarget?.productName}</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-3 py-2">
                        <div className="space-y-1.5">
                            <Label htmlFor="rw-assignee">Rework team / assignee</Label>
                            <Input id="rw-assignee" value={reworkForm.assignedTo}
                                onChange={(e) => setReworkForm({ ...reworkForm, assignedTo: e.target.value })} placeholder="e.g. Fabrication team B" />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="rw-priority">Priority</Label>
                            <select id="rw-priority" className="w-full px-3 py-2 border rounded-md text-sm" value={reworkForm.priority}
                                onChange={(e) => setReworkForm({ ...reworkForm, priority: e.target.value as 'High' | 'Medium' | 'Low' })}>
                                <option value="High">High</option>
                                <option value="Medium">Medium</option>
                                <option value="Low">Low</option>
                            </select>
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="rw-notes">Instructions</Label>
                            <Textarea id="rw-notes" rows={3} value={reworkForm.notes}
                                onChange={(e) => setReworkForm({ ...reworkForm, notes: e.target.value })} />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setReworkTarget(null)} disabled={reworkSaving}>Cancel</Button>
                        <Button className="bg-blue-600 hover:bg-blue-700" onClick={sendToRework} disabled={reworkSaving}>Raise Rework</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Create Defect Dialog */}
            <Dialog open={createOpen} onOpenChange={(open) => { setCreateOpen(open); if (!open) resetForm(); }}>
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Report a Defect</DialogTitle>
                        <DialogDescription>Log a new defect (non-conformance) for {selectedProject.name}.</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-2">
                        <div className="space-y-1.5">
                            <Label htmlFor="defect-title">Title *</Label>
                            <Input id="defect-title" placeholder="e.g. Surface finish out of spec"
                                value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="defect-description">Description *</Label>
                            <Textarea id="defect-description" rows={3} placeholder="Describe the defect"
                                value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                                <Label htmlFor="defect-severity">Severity</Label>
                                <select id="defect-severity" className="w-full px-3 py-2 border rounded-md text-sm"
                                    value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}>
                                    <option value="Critical">Critical</option>
                                    <option value="Major">Major</option>
                                    <option value="Minor">Minor</option>
                                </select>
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="defect-type">Type</Label>
                                <select id="defect-type" className="w-full px-3 py-2 border rounded-md text-sm"
                                    value={form.ncrType} onChange={(e) => setForm({ ...form, ncrType: e.target.value })}>
                                    <option value="Product">Product</option>
                                    <option value="Process">Process</option>
                                    <option value="Material">Material</option>
                                    <option value="Supplier">Supplier</option>
                                    <option value="Customer Complaint">Customer Complaint</option>
                                    <option value="Audit Finding">Audit Finding</option>
                                    <option value="System">System</option>
                                    <option value="Documentation">Documentation</option>
                                    <option value="Other">Other</option>
                                </select>
                            </div>
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="defect-reportedBy">Reported By</Label>
                            <Input id="defect-reportedBy" placeholder="Your name"
                                value={form.reportedByName} onChange={(e) => setForm({ ...form, reportedByName: e.target.value })} />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={submitting}>Cancel</Button>
                        <Button className="bg-blue-600 hover:bg-blue-700" onClick={handleCreate} disabled={submitting}>
                            {submitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                            Create Defect
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
