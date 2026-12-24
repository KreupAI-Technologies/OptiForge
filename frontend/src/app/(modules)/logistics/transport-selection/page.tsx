'use client';

export const dynamic = 'force-dynamic';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import {
  ArrowRight,
  MapPin,
  Search,
  FolderKanban,
  Building2,
  Loader2,
} from 'lucide-react';
import { currencySign } from '@/lib/currency';
import { projectManagementService, Project } from '@/services/ProjectManagementService';
import { LogisticsService, DeliveryCoordinationDto } from '@/services/logistics.service';

interface ProjectInfo {
    id: string;
    name: string;
    clientName: string;
    status: string;
    projectCode?: string;
    location: string;
}

/**
 * Resolve (or create) the DeliveryCoordination record for a project.
 * Coordinations are keyed by woNumber + customerName (no projectId link exists
 * in the backend), so we derive woNumber from the project's code/id and match
 * on woNumber; if none exists we create one.
 */
async function resolveCoordination(
    project: ProjectInfo,
    seed?: Partial<DeliveryCoordinationDto>,
): Promise<DeliveryCoordinationDto> {
    const woNumber = project.projectCode || project.id;
    const existing = await LogisticsService.getDeliveryCoordinations();
    const match = existing.find((c) => c.woNumber === woNumber);
    if (match) return match;
    return LogisticsService.createDeliveryCoordination({
        woNumber,
        customerName: project.clientName,
        ...seed,
    });
}

interface TransportOption {
    id: string;
    provider: string;
    companyType: string;
    modes: string[];
    city: string;
    rating: number;
    onTimeRate: number;
    shipments: number;
    /** The carrier's cheapest active rate, preferably to the project's location. */
    rate?: { route: string; baseRate: number; perKgRate: number; currency?: string };
}

const OWN_FLEET = 'Own Fleet';

/** Active transport companies with their rate on file (Logistics > Carriers). */
async function loadTransportOptions(destination: string): Promise<TransportOption[]> {
    const [companies, rates] = await Promise.all([
        LogisticsService.getTransportCompanies({ status: 'Active' }),
        LogisticsService.getCarrierRates(),
    ]);
    const place = destination.toLowerCase();
    return companies.map((c) => {
        const own = rates
            .filter((r) => r.isActive && String(r.carrier).toLowerCase() === String(c.companyName).toLowerCase())
            .sort((a, b) => Number(a.baseRate) - Number(b.baseRate));
        const best = own.find((r) => r.destination && place.includes(String(r.destination).toLowerCase())) ?? own[0];
        return {
            id: c.id,
            provider: c.companyName,
            companyType: c.companyType ?? '',
            modes: Array.isArray(c.serviceTypes) ? c.serviceTypes : [],
            city: c.city ?? '',
            rating: Number(c.performanceRating) || 0,
            onTimeRate: Number(c.onTimeDeliveryRate) || 0,
            shipments: Number(c.totalShipmentsHandled) || 0,
            rate: best && {
                route: [best.origin, best.destination].filter(Boolean).join(' to '),
                baseRate: Number(best.baseRate) || 0,
                perKgRate: Number(best.perKgRate) || 0,
                currency: best.currency,
            },
        };
    });
}

export default function TransportSelectionPage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { toast } = useToast();

    // Project selection state
    const [projects, setProjects] = useState<ProjectInfo[]>([]);
    const [selectedProject, setSelectedProject] = useState<ProjectInfo | null>(null);
    const [projectSearch, setProjectSearch] = useState('');
    const [isLoadingProjects, setIsLoadingProjects] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Page data state
    const [transportOptions, setTransportOptions] = useState<TransportOption[]>([]);
    const [loadingOptions, setLoadingOptions] = useState(false);
    const [optionsError, setOptionsError] = useState<string | null>(null);
    const [selectedTransport, setSelectedTransport] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (!selectedProject) return;
        let active = true;
        setLoadingOptions(true);
        setOptionsError(null);
        loadTransportOptions(selectedProject.location)
            .then((options) => active && setTransportOptions(options))
            .catch((err) => active && setOptionsError(err instanceof Error ? err.message : 'Failed to load transport companies'))
            .finally(() => active && setLoadingOptions(false));
        return () => {
            active = false;
        };
    }, [selectedProject]);

    useEffect(() => {
        loadProjects();
    }, []);

    const loadProjects = async () => {
        try {
            setError(null);
            const allProjects = await projectManagementService.getProjects();
            const projectInfos: ProjectInfo[] = allProjects.map((p: Project) => ({
                id: p.id,
                name: p.name || `Project ${p.id}`,
                clientName: p.clientName || 'Unknown Client',
                status: p.status || 'active',
                projectCode: p.projectCode,
                location: p.location ?? '',
            }));
            setProjects(projectInfos);

            const projectId = searchParams.get('projectId');
            if (projectId) {
                const found = projectInfos.find(p => p.id === projectId);
                if (found) {
                    setSelectedProject(found);
                }
            }
        } catch (err) {
            console.error('Error loading projects:', err);
            setError(err instanceof Error ? err.message : 'Failed to load projects');
        } finally {
            setIsLoadingProjects(false);
        }
    };

    const handleProjectSelect = (project: ProjectInfo) => {
        setSelectedProject(project);
        toast({ title: 'Project Selected', description: `Viewing transport options for ${project.name}` });
    };

    const handleChangeProject = () => {
        setSelectedProject(null);
    };

    const filteredProjects = projects.filter(p =>
        (p.name ?? '').toLowerCase().includes(projectSearch.toLowerCase()) ||
        (p.clientName ?? '').toLowerCase().includes(projectSearch.toLowerCase())
    );

    const handleSelectTransport = async (id: string, provider: string) => {
        if (!selectedProject || submitting) return;
        setSubmitting(true);
        const option = transportOptions.find(o => o.id === id);
        try {
            const coordination = await resolveCoordination(selectedProject, {
                transporter: provider,
            });
            await LogisticsService.updateDeliveryCoordination(coordination.id, {
                transporter: provider,
                transportMethod: option?.companyType === OWN_FLEET ? 'Own Vehicle' : 'Third Party',
                status: 'Coordinated',
            });
            setSelectedTransport(id);
            toast({
                title: 'Transport Selected',
                description: `${provider} has been assigned to this delivery`,
                variant: 'success',
            });
        } catch (err) {
            console.error('Error selecting transport:', err);
            toast({
                title: 'Failed to Select Transport',
                description: err instanceof Error ? err.message : 'Could not save transport selection',
                variant: 'destructive',
            });
        } finally {
            setSubmitting(false);
        }
    };

    // Project Selection View
    if (!selectedProject) {
        return (
            <div className="w-full h-screen overflow-y-auto bg-gray-50">
                <div className="px-3 py-3 space-y-3">
                    <div className="bg-white rounded-lg border p-3">
                        <div className="flex items-center gap-3">
                            <div>
                                <h1 className="text-xl font-semibold text-gray-900">Transport Selection</h1>
                                <p className="text-sm text-gray-600">Select a project to choose transport method</p>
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
                            className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                        />
                    </div>

                    {error ? (
                        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-center">
                            <p className="text-red-700 font-medium">Failed to load projects</p>
                            <p className="text-sm text-red-600 mt-1">{error}</p>
                            <Button className="mt-3" variant="outline" onClick={loadProjects}>Retry</Button>
                        </div>
                    ) : isLoadingProjects ? (
                        <div className="flex items-center justify-center py-6">
                            <Loader2 className="h-5 w-5 animate-spin text-orange-600" />
                            <span className="ml-2 text-gray-600">Loading projects...</span>
                        </div>
                    ) : filteredProjects.length === 0 ? (
                        <div className="rounded-lg border bg-white p-3 text-center text-gray-500">
                            No projects found.
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                            {filteredProjects.map((project) => (
                                <Card key={project.id} className="cursor-pointer" onClick={() => handleProjectSelect(project)}>
                                    <CardHeader className="pb-2">
                                        <div className="flex items-start justify-between">
                                            <div className="flex items-center gap-2">
                                                <FolderKanban className="h-4 w-4 text-orange-600" />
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
                                        <Button className="w-full" onClick={(e) => { e.stopPropagation(); handleProjectSelect(project); }}>Select Project</Button>
                                    </CardFooter>
                                </Card>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        );
    }

    // Main Content View
    return (
        <div className="p-3 space-y-2">
            <div className="flex justify-between items-center">
                <div className="space-y-1">
                    <h1 className="text-xl font-semibold flex items-center gap-2">
                        Transport Selection
                    </h1>
                    <p className="text-muted-foreground">
                        {selectedProject.name} • {selectedProject.clientName}
                    </p>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" onClick={handleChangeProject}>
                        Change Project
                    </Button>
                    <Button
                        onClick={() => router.push('/logistics/site-location')}
                        disabled={!selectedTransport}
                    >
                        Next: Site Location <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                </div>
            </div>

            <Card className="border border-blue-200 bg-blue-50">
                <CardContent className="pt-3">
                    <div className="flex items-center gap-2">
                        <MapPin className="h-4 w-4 text-blue-600" />
                        <div>
                            <div className="font-medium">Delivery Destination</div>
                            <div className="text-blue-600 text-sm">{selectedProject.location || 'No location on the project yet'}</div>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {loadingOptions && (
                <div className="flex items-center gap-2 text-sm text-gray-600">
                    <Loader2 className="h-4 w-4 animate-spin" /> Loading transport companies...
                </div>
            )}
            {optionsError && <p className="text-sm text-red-700">{optionsError}</p>}
            {!loadingOptions && !optionsError && transportOptions.length === 0 && (
                <div className="rounded-lg border bg-white p-3 text-sm text-gray-500">
                    No active transport companies. Add them under Logistics, Transporters.
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                {transportOptions.map((option) => (
                    <Card
                        key={option.id}
                        className={`cursor-pointer ${selectedTransport === option.id ? 'border-2 border-orange-600' : ''}`}
                        onClick={() => handleSelectTransport(option.id, option.provider)}
                    >
                        <CardHeader>
                            <div className="flex items-start justify-between gap-2">
                                <div>
                                    <CardTitle className="text-base">{option.provider}</CardTitle>
                                    <p className="text-sm text-muted-foreground">
                                        {[option.companyType, option.city].filter(Boolean).join(' • ')}
                                    </p>
                                </div>
                                <div className="flex flex-wrap justify-end gap-1">
                                    {selectedTransport === option.id && <Badge>Selected</Badge>}
                                    {option.modes.map((mode) => (
                                        <Badge key={mode} variant="outline">{mode}</Badge>
                                    ))}
                                </div>
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="grid grid-cols-3 gap-2 text-sm">
                                <div>
                                    <div className="text-muted-foreground">Rate on file</div>
                                    {option.rate ? (
                                        <>
                                            <div className="font-semibold">
                                                {currencySign(option.rate.currency)}{option.rate.baseRate.toLocaleString()}
                                                {option.rate.perKgRate > 0 && ` + ${currencySign(option.rate.currency)}${option.rate.perKgRate}/kg`}
                                            </div>
                                            <div className="text-xs text-muted-foreground">{option.rate.route}</div>
                                        </>
                                    ) : (
                                        <div className="font-semibold">None</div>
                                    )}
                                </div>
                                <div>
                                    <div className="text-muted-foreground">On time</div>
                                    <div className="font-semibold">{option.shipments > 0 ? `${option.onTimeRate}%` : 'No shipments yet'}</div>
                                </div>
                                <div>
                                    <div className="text-muted-foreground">Rating</div>
                                    <div className="font-semibold">{option.rating > 0 ? `${option.rating} / 5` : '-'}</div>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                ))}
            </div>

            {selectedTransport && (
                <Card className="border border-green-200 bg-green-50">
                    <CardContent className="pt-3">
                        <div className="text-sm text-green-600">
                            ✓ Transport method selected. Click "Next" to proceed with site location details.
                        </div>
                    </CardContent>
                </Card>
            )}
        </div>
    );
}
