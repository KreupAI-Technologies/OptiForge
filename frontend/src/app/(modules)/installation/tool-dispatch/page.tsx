'use client';

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { projectManagementService, Project } from '@/services/ProjectManagementService';
import { toolDeploymentService, ToolDeployment } from '@/services/ToolDeploymentService';
import {
    ArrowLeft,
    ArrowRight,
    Truck,
    PackageCheck,
    MapPin,
    Calendar,
    Search,
    Loader2,
    FolderKanban,
    Building2
} from 'lucide-react';

interface ProjectInfo {
    id: string;
    name: string;
    clientName: string;
    status: string;
}

function ToolDispatchPageContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { toast } = useToast();

    // Project selection state
    const [projects, setProjects] = useState<ProjectInfo[]>([]);
    const [selectedProject, setSelectedProject] = useState<ProjectInfo | null>(null);
    const [projectSearch, setProjectSearch] = useState('');
    const [isLoadingProjects, setIsLoadingProjects] = useState(true);

    const [dispatched, setDispatched] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [siteTools, setSiteTools] = useState<ToolDeployment[]>([]);
    const [form, setForm] = useState({ vehicleNo: '', driverName: '', driverPhone: '' });
    const [formError, setFormError] = useState<string | null>(null);

    useEffect(() => {
        if (!selectedProject) { setSiteTools([]); return; }
        setDispatched(false);
        toolDeploymentService
            .getDeployedTools(selectedProject.id)
            .then((rows) => setSiteTools(rows.filter((d) => d.status === 'ISSUED')))
            .catch(() => setSiteTools([]));
    }, [selectedProject]);

    useEffect(() => {
        loadProjects();
    }, []);

    const loadProjects = async () => {
        try {
            const allProjects = await projectManagementService.getProjects();
            const projectInfos: ProjectInfo[] = allProjects.map((p: Project) => ({
                id: p.id,
                name: p.name || `Project ${p.id}`,
                clientName: p.clientName || 'Unknown Client',
                status: p.status || 'active',
            }));
            setProjects(projectInfos);

            const projectId = searchParams.get('projectId');
            if (projectId) {
                const found = projectInfos.find(p => p.id === projectId);
                if (found) setSelectedProject(found);
            }
        } catch (error) {
            console.error('Error loading projects:', error);
        } finally {
            setIsLoadingProjects(false);
        }
    };

    const handleProjectSelect = (project: ProjectInfo) => {
        setSelectedProject(project);
        toast({ title: 'Project Selected', description: `Viewing tool dispatch for ${project.name}` });
    };

    const handleChangeProject = () => setSelectedProject(null);

    const filteredProjects = projects.filter(p =>
        (p.name ?? '').toLowerCase().includes(projectSearch.toLowerCase()) ||
        (p.clientName ?? '').toLowerCase().includes(projectSearch.toLowerCase())
    );

    const handleDispatch = async () => {
        if (!selectedProject) return;
        if (!form.vehicleNo.trim() || !form.driverName.trim()) {
            setFormError('Enter the vehicle number and driver name.');
            return;
        }
        setFormError(null);
        setIsSubmitting(true);
        try {
            await projectManagementService.dispatchInstallTools({
                projectId: selectedProject.id,
                vehicleNo: (form.vehicleNo ?? '').trim(),
                driverName: (form.driverName ?? '').trim(),
                driverPhone: (form.driverPhone ?? '').trim() || undefined,
            });
            setDispatched(true);
            toast({
                title: 'Tools Dispatched',
                description: `${siteTools.length} tool(s) dispatched to site in ${(form.vehicleNo ?? '').trim()}.`,
            });
            router.push(`/installation/team-assignment?projectId=${selectedProject.id}`);
        } catch (error) {
            const msg = error instanceof Error && error.message ? error.message : 'Could not dispatch tools.';
            setFormError(msg);
            toast({ variant: 'destructive', title: 'Dispatch Failed', description: msg });
        } finally {
            setIsSubmitting(false);
        }
    };

    // Project Selection View
    if (!selectedProject) {
        return (
            <div className="w-full h-screen overflow-y-auto bg-gray-50">
                <div className="px-4 py-4 space-y-4">
                    <div className="bg-white rounded-lg border p-4">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-orange-100 rounded-lg flex items-center justify-center">
                                <Truck className="h-5 w-5 text-orange-600" />
                            </div>
                            <div>
                                <h1 className="text-2xl font-bold text-gray-900">Tool Dispatch</h1>
                                <p className="text-sm text-gray-600">Select a project to dispatch tools</p>
                            </div>
                        </div>
                    </div>

                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                        <input
                            type="text"
                            placeholder="Search projects..."
                            value={projectSearch}
                            onChange={(e) => setProjectSearch(e.target.value)}
                            className="w-full pl-10 pr-4 py-2 border rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                        />
                    </div>

                    {isLoadingProjects ? (
                        <div className="flex items-center justify-center py-12">
                            <Loader2 className="h-8 w-8 animate-spin text-orange-600" />
                            <span className="ml-2 text-gray-600">Loading projects...</span>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                            {filteredProjects.map((project) => (
                                <Card key={project.id} className="hover:shadow-lg transition-shadow cursor-pointer" onClick={() => handleProjectSelect(project)}>
                                    <CardHeader className="pb-2">
                                        <div className="flex items-start justify-between">
                                            <div className="flex items-center gap-2">
                                                <FolderKanban className="h-5 w-5 text-orange-600" />
                                                <CardTitle className="text-base">{project.name}</CardTitle>
                                            </div>
                                            <Badge variant="outline" className="capitalize">{project.status}</Badge>
                                        </div>
                                    </CardHeader>
                                    <CardContent className="pb-2">
                                        <div className="flex items-center gap-1 text-sm text-gray-600">
                                            <Building2 className="h-4 w-4" />
                                            <span>{project.clientName}</span>
                                        </div>
                                    </CardContent>
                                    <CardFooter>
                                        <Button
                                            className="w-full bg-orange-600 hover:bg-orange-700"
                                            onClick={(e) => { e.stopPropagation(); handleProjectSelect(project); }}
                                        >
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

    return (
        <div className="w-full py-2 space-y-8">
            <div className="flex justify-between items-center">
                <div className="space-y-1">
                    <h1 className="text-3xl font-bold flex items-center gap-2">
                        <Truck className="h-8 w-8 text-orange-600" />
                        8.2 Tool Dispatch
                    </h1>
                    <p className="text-muted-foreground">
                        {selectedProject.name} • {selectedProject.clientName}
                    </p>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" onClick={handleChangeProject}>
                        Change Project
                    </Button>
                    <Button variant="outline" onClick={() => router.push(`/installation/tool-prep?projectId=${selectedProject.id}`)}>
                        <ArrowLeft className="mr-2 h-4 w-4" /> Back
                    </Button>
                    <Button
                        onClick={handleDispatch}
                        disabled={dispatched || isSubmitting || siteTools.length === 0}
                    >
                        {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        {dispatched ? 'Dispatched' : 'Confirm Dispatch'}
                        <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <Card>
                    <CardHeader>
                        <CardTitle>Dispatch Details</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2">
                        <div className="flex items-start gap-3">
                            <MapPin className="h-5 w-5 text-muted-foreground mt-0.5" />
                            <div>
                                <div className="font-medium">Destination</div>
                                <div className="text-sm text-muted-foreground">{selectedProject.clientName}</div>
                            </div>
                        </div>
                        <div className="flex items-start gap-3">
                            <PackageCheck className="h-5 w-5 text-muted-foreground mt-0.5" />
                            <div>
                                <div className="font-medium">Items</div>
                                {siteTools.length === 0 ? (
                                    <div className="text-sm text-muted-foreground">
                                        No tools issued to this site yet. Prepare tools first.
                                    </div>
                                ) : (
                                    <ul className="text-sm text-muted-foreground list-disc pl-4">
                                        {siteTools.map((t) => (
                                            <li key={t.id}>{t.toolId}{t.toolName ? ` · ${t.toolName}` : ''}</li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                        </div>
                        <div className="flex items-start gap-3">
                            <Calendar className="h-5 w-5 text-muted-foreground mt-0.5" />
                            <div className="grid gap-2 w-full">
                                <div className="font-medium">Vehicle &amp; Driver</div>
                                <input
                                    placeholder="Vehicle number"
                                    value={form.vehicleNo}
                                    onChange={(e) => setForm({ ...form, vehicleNo: e.target.value })}
                                    className="border rounded-md px-3 py-2 text-sm"
                                    disabled={dispatched}
                                />
                                <input
                                    placeholder="Driver name"
                                    value={form.driverName}
                                    onChange={(e) => setForm({ ...form, driverName: e.target.value })}
                                    className="border rounded-md px-3 py-2 text-sm"
                                    disabled={dispatched}
                                />
                                <input
                                    placeholder="Driver phone (optional)"
                                    value={form.driverPhone}
                                    onChange={(e) => setForm({ ...form, driverPhone: e.target.value })}
                                    className="border rounded-md px-3 py-2 text-sm"
                                    disabled={dispatched}
                                />
                                {formError && <p className="text-sm text-red-600">{formError}</p>}
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Status</CardTitle>
                    </CardHeader>
                    <CardContent className="flex flex-col items-center justify-center h-40">
                        {dispatched ? (
                            <div className="text-center space-y-2">
                                <div className="h-12 w-12 bg-green-100 text-green-600 rounded-full flex items-center justify-center">
                                    <PackageCheck className="h-6 w-6" />
                                </div>
                                <h3 className="font-bold text-lg text-green-700">Dispatched</h3>
                                <p className="text-sm text-green-600">Tools are on the way</p>
                            </div>
                        ) : (
                            <div className="text-center space-y-2">
                                <div className="h-12 w-12 bg-orange-100 text-orange-600 rounded-full flex items-center justify-center">
                                    <Truck className="h-6 w-6" />
                                </div>
                                <h3 className="font-bold text-lg text-orange-700">Ready for Dispatch</h3>
                                <p className="text-sm text-orange-600">Waiting for confirmation</p>
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}

export default function ToolDispatchPage() {
    return (
        <Suspense fallback={<div>Loading tool dispatch...</div>}>
            <ToolDispatchPageContent />
        </Suspense>
    );
}
