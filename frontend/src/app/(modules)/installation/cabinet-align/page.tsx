'use client';

import { useState, useEffect, useRef, Suspense, type ChangeEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { projectManagementService, Project } from '@/services/ProjectManagementService';
import { AttachmentsService } from '@/services/attachments.service';

/** Alignment photos are linked to the checklist item in the attachments module. */
const PHOTO_ENTITY = 'installation-checklist-item';
import {
    ArrowLeft,
    ArrowRight,
    Ruler,
    CheckCircle2,
    AlertTriangle,
    Camera,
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

interface AlignmentCheck {
    id: string;
    section: string;
    status: 'Pending' | 'Aligned' | 'Issue';
    deviation: string;
    notes: string;
}

const CHECKLIST_TYPE = 'cabinet-align';

function CabinetAlignPageContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { toast } = useToast();

    // Project selection state
    const [projects, setProjects] = useState<ProjectInfo[]>([]);
    const [selectedProject, setSelectedProject] = useState<ProjectInfo | null>(null);
    const [projectSearch, setProjectSearch] = useState('');
    const [isLoadingProjects, setIsLoadingProjects] = useState(true);

    const [checks, setChecks] = useState<AlignmentCheck[]>([]);
    const [isLoadingChecks, setIsLoadingChecks] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [photoCounts, setPhotoCounts] = useState<Record<string, number>>({});
    const [uploadingId, setUploadingId] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const photoCheckRef = useRef<string | null>(null);

    const loadPhotoCounts = async (ids: string[]) => {
        const entries = await Promise.all(
            ids.map(async (id) => {
                try {
                    return [id, (await AttachmentsService.list(PHOTO_ENTITY, id)).length] as const;
                } catch {
                    return [id, 0] as const;
                }
            }),
        );
        setPhotoCounts(Object.fromEntries(entries));
    };

    const pickPhoto = (id: string) => {
        photoCheckRef.current = id;
        fileInputRef.current?.click();
    };

    const handlePhotoChosen = async (e: ChangeEvent<HTMLInputElement>) => {
        const id = photoCheckRef.current;
        const files = Array.from(e.target.files ?? []);
        e.target.value = '';
        if (!id || files.length === 0) return;
        setUploadingId(id);
        try {
            await Promise.all(files.map((f) => AttachmentsService.upload(f, PHOTO_ENTITY, id)));
            setPhotoCounts((prev) => ({ ...prev, [id]: (prev[id] ?? 0) + files.length }));
            toast({ title: 'Photo Added', description: `${files.length} photo(s) attached to this section.` });
        } catch (error) {
            toast({
                variant: 'destructive',
                title: 'Upload Failed',
                description: error instanceof Error ? error.message : 'Could not upload the photo.',
            });
        } finally {
            setUploadingId(null);
        }
    };

    useEffect(() => {
        loadProjects();
    }, []);

    useEffect(() => {
        if (selectedProject) loadChecklist(selectedProject.id);
    }, [selectedProject]);

    const loadChecklist = async (projectId: string) => {
        setIsLoadingChecks(true);
        try {
            const items = await projectManagementService.getInstallationChecklist(projectId, CHECKLIST_TYPE);
            setChecks(
                items.map((it) => ({
                    id: it.id,
                    section: it.label,
                    status: (it.status as AlignmentCheck['status']) || 'Pending',
                    deviation: it.deviation != null ? String(it.deviation) : '-',
                    notes: it.notes || '',
                })),
            );
            loadPhotoCounts(items.map((it) => it.id));
        } catch (error) {
            console.error('Error loading cabinet alignment checklist:', error);
        } finally {
            setIsLoadingChecks(false);
        }
    };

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
        toast({ title: 'Project Selected', description: `Viewing cabinet alignment for ${project.name}` });
    };

    const handleChangeProject = () => setSelectedProject(null);

    const filteredProjects = projects.filter(p =>
        (p.name ?? '').toLowerCase().includes(projectSearch.toLowerCase()) ||
        (p.clientName ?? '').toLowerCase().includes(projectSearch.toLowerCase())
    );

    const handleStatusChange = (id: string, status: AlignmentCheck['status']) => {
        setChecks(checks.map(c =>
            c.id === id ? { ...c, status } : c
        ));
        projectManagementService.updateInstallationChecklistItem(id, { status }).catch((error) => {
            console.error('Error saving alignment status:', error);
            toast({ variant: 'destructive', title: 'Save Failed', description: 'Could not save status. Please retry.' });
        });
    };

    const handleDeviationChange = (id: string, value: string) => {
        setChecks(checks.map(c => (c.id === id ? { ...c, deviation: value } : c)));
    };

    const handleDeviationCommit = (id: string, value: string) => {
        const trimmed = value.trim();
        const num = trimmed === '' || trimmed === '-' ? null : Number(trimmed);
        projectManagementService
            .updateInstallationChecklistItem(id, { deviation: Number.isNaN(num as number) ? null : num })
            .catch((error) => {
                console.error('Error saving deviation:', error);
                toast({ variant: 'destructive', title: 'Save Failed', description: 'Could not save deviation.' });
            });
    };

    const handleNotesChange = (id: string, value: string) => {
        setChecks(checks.map(c => (c.id === id ? { ...c, notes: value } : c)));
    };

    const handleNotesCommit = (id: string, value: string) => {
        projectManagementService
            .updateInstallationChecklistItem(id, { notes: value })
            .catch((error) => {
                console.error('Error saving notes:', error);
                toast({ variant: 'destructive', title: 'Save Failed', description: 'Could not save notes.' });
            });
    };

    const handleComplete = async () => {
        if (!selectedProject) return;
        setIsSubmitting(true);
        try {
            const aligned = checks.filter(c => c.status === 'Aligned').length;
            await projectManagementService.completeInstallationChecklist(selectedProject.id, CHECKLIST_TYPE);
            await projectManagementService.createInstallDailyReport({
                projectId: selectedProject.id,
                workDone: `Cabinet alignment verified: ${aligned}/${checks.length} sections aligned (${checks.map(c => c.section).join(', ')}).`,
                overallProgress: 60,
            });
            toast({
                title: 'Alignment Verified',
                description: 'Cabinet alignment checks completed. Progress saved.',
            });
            router.push(`/installation/trial-wall?projectId=${selectedProject.id}`);
        } catch (error) {
            console.error('Error saving cabinet alignment progress:', error);
            toast({
                variant: 'destructive',
                title: 'Save Failed',
                description: 'Could not record alignment progress. Please try again.',
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    const getStatusBadge = (status: AlignmentCheck['status']) => {
        const styles = {
            'Aligned': 'bg-green-100 text-green-800 hover:bg-green-100',
            'Pending': 'bg-gray-100 text-gray-800 hover:bg-gray-100',
            'Issue': 'bg-red-100 text-red-800 hover:bg-red-100'
        };
        return <Badge className={styles[status]}>{status}</Badge>;
    };

    // Project Selection View
    if (!selectedProject) {
        return (
            <div className="w-full h-screen overflow-y-auto bg-gray-50">
                <div className="px-4 py-4 space-y-4">
                    <div className="bg-white rounded-lg border p-4">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-orange-100 rounded-lg flex items-center justify-center">
                                <Ruler className="h-5 w-5 text-orange-600" />
                            </div>
                            <div>
                                <h1 className="text-2xl font-bold text-gray-900">Cabinet Alignment</h1>
                                <p className="text-sm text-gray-600">Select a project to check alignment</p>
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
            <input ref={fileInputRef} type="file" accept="image/*" capture="environment" multiple className="hidden" onChange={handlePhotoChosen} />
            <div className="flex justify-between items-center">
                <div className="space-y-1">
                    <h1 className="text-3xl font-bold flex items-center gap-2">
                        <Ruler className="h-8 w-8 text-orange-600" />
                        8.4 Cabinet Alignment
                    </h1>
                    <p className="text-muted-foreground">
                        {selectedProject.name} • {selectedProject.clientName}
                    </p>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" onClick={handleChangeProject}>
                        Change Project
                    </Button>
                    <Button variant="outline" onClick={() => router.push(`/installation/team-assignment?projectId=${selectedProject.id}`)}>
                        <ArrowLeft className="mr-2 h-4 w-4" /> Back
                    </Button>
                    <Button
                        onClick={handleComplete}
                        disabled={checks.some(c => c.status === 'Pending') || isSubmitting}
                    >
                        {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Next: Trial Wall <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="text-sm font-medium text-muted-foreground">Pending Checks</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">
                            {checks.filter(c => c.status === 'Pending').length}
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="text-sm font-medium text-muted-foreground">Aligned</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-green-600">
                            {checks.filter(c => c.status === 'Aligned').length}
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="text-sm font-medium text-muted-foreground">Issues Found</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-red-600">
                            {checks.filter(c => c.status === 'Issue').length}
                        </div>
                    </CardContent>
                </Card>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>Alignment Checklist</CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="rounded-md border">
                        <table className="w-full text-sm text-left">
                            <thead className="bg-muted/50 text-muted-foreground">
                                <tr>
                                    <th className="p-4 font-medium">Section</th>
                                    <th className="p-4 font-medium">Status</th>
                                    <th className="p-4 font-medium">Deviation (mm)</th>
                                    <th className="p-4 font-medium">Notes</th>
                                    <th className="p-4 font-medium text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {checks.map((check) => (
                                    <tr key={check.id} className="border-t hover:bg-muted/50">
                                        <td className="p-4 font-medium">{check.section}</td>
                                        <td className="p-4">{getStatusBadge(check.status)}</td>
                                        <td className="p-4">
                                            <input
                                                type="text"
                                                className="w-20 border rounded px-2 py-1 text-sm"
                                                placeholder="0 mm"
                                                disabled={check.status === 'Pending'}
                                                value={check.deviation === '-' ? '' : check.deviation}
                                                onChange={(e) => handleDeviationChange(check.id, e.target.value)}
                                                onBlur={(e) => handleDeviationCommit(check.id, e.target.value)}
                                            />
                                        </td>
                                        <td className="p-4">
                                            <input
                                                type="text"
                                                className="w-full border rounded px-2 py-1 text-sm"
                                                placeholder="Add notes..."
                                                value={check.notes}
                                                onChange={(e) => handleNotesChange(check.id, e.target.value)}
                                                onBlur={(e) => handleNotesCommit(check.id, e.target.value)}
                                            />
                                        </td>
                                        <td className="p-4 text-right">
                                            <div className="flex justify-end gap-2">
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    className="text-green-600 hover:text-green-700 hover:bg-green-50"
                                                    onClick={() => handleStatusChange(check.id, 'Aligned')}
                                                >
                                                    <CheckCircle2 className="h-4 w-4" />
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    className="text-red-600 hover:text-red-700 hover:bg-red-50"
                                                    onClick={() => handleStatusChange(check.id, 'Issue')}
                                                >
                                                    <AlertTriangle className="h-4 w-4" />
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    aria-label="Attach photo"
                                                    disabled={uploadingId === check.id}
                                                    onClick={() => pickPhoto(check.id)}
                                                >
                                                    {uploadingId === check.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
                                                    {photoCounts[check.id] ? <span className="ml-1 text-xs">{photoCounts[check.id]}</span> : null}
                                                </Button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}

export default function CabinetAlignPage() {
    return (
        <Suspense fallback={<div>Loading cabinet align...</div>}>
            <CabinetAlignPageContent />
        </Suspense>
    );
}
