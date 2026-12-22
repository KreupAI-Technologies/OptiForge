'use client';

export const dynamic = 'force-dynamic';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import {
    Truck,
    CheckCircle,
    Clock,
    User,
    Calendar,
    ArrowLeft,
    FileText,
    Package,
    FolderKanban,
    Search,
    Building2,
    Loader2,
} from 'lucide-react';
import { projectManagementService } from '@/services/ProjectManagementService';
import { PackagingService, PackagingStagingDto } from '@/services/packaging.service';

interface ProjectInfo {
    id: string;
    name: string;
    clientName: string;
    status: string;
}

interface StagedItem {
    id: string;
    woNumber: string;
    productName: string;
    quantity: number;
    packingComplete: boolean;
    shippingBillNumber?: string;
    status: 'Staging' | 'Ready to Ship' | 'Shipped';
    stagedDate: string;
    customerName: string;
    deliveryAddress: string;
    transportMethod: 'Own Vehicle' | 'Third Party' | 'Courier';
}

function mapStaging(m: PackagingStagingDto): StagedItem {
    return {
        id: m.id || '',
        woNumber: m.woNumber || '',
        productName: m.productName || '',
        quantity: Number(m.quantity) || 0,
        packingComplete: !!m.packingComplete,
        shippingBillNumber: m.shippingBillNumber || '',
        status: (m.status || 'Staging') as StagedItem['status'],
        stagedDate: m.stagedDate || '',
        customerName: m.customerName || '',
        deliveryAddress: m.deliveryAddress || '',
        transportMethod: (m.transportMethod || 'Own Vehicle') as StagedItem['transportMethod'],
    };
}

export default function DispatchStagingPage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { toast } = useToast();

    // Project selection state
    const [projects, setProjects] = useState<ProjectInfo[]>([]);
    const [selectedProject, setSelectedProject] = useState<ProjectInfo | null>(null);
    const [projectsLoading, setProjectsLoading] = useState(true);
    const [projectSearch, setProjectSearch] = useState('');

    // Staged items state
    const [items, setItems] = useState<StagedItem[]>([]);
    const [filterStatus, setFilterStatus] = useState<string>('all');
    const [loading, setLoading] = useState(false);
    const [updatingId, setUpdatingId] = useState<string | null>(null);

    const loadStaging = async (projectId: string) => {
        setLoading(true);
        try {
            const data = await PackagingService.getStaging(projectId);
            setItems(Array.isArray(data) ? data.map(mapStaging) : []);
        } catch (error) {
            console.error('Failed to load staged items:', error);
            setItems([]);
        } finally {
            setLoading(false);
        }
    };

    const handleAdvanceStatus = async (item: StagedItem, newStatus: StagedItem['status']) => {
        if (!item.id || !selectedProject) return;
        try {
            setUpdatingId(item.id);
            await PackagingService.updateStaging(item.id, { status: newStatus });
            toast({
                title: newStatus === 'Shipped' ? 'Item Shipped' : 'Marked Ready to Ship',
                description: `${item.productName} is now ${newStatus}.`,
            });
            await loadStaging(selectedProject.id);
        } catch (error) {
            console.error('Failed to update staged item:', error);
            toast({
                title: 'Update Failed',
                description: error instanceof Error ? error.message : 'Could not update the staged item.',
                variant: 'destructive',
            });
        } finally {
            setUpdatingId(null);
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

    // Load staged items when project is selected
    useEffect(() => {
        if (!selectedProject) return;
        loadStaging(selectedProject.id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedProject]);

    const handleProjectSelect = (project: ProjectInfo) => {
        setSelectedProject(project);
        router.push(`/packaging/staging?projectId=${project.id}`);
        toast({ title: 'Project Selected', description: `Viewing dispatch staging for ${project.name}` });
    };

    const filteredProjects = projects.filter(p =>
        (p.name ?? '').toLowerCase().includes(projectSearch.toLowerCase()) ||
        (p.clientName ?? '').toLowerCase().includes(projectSearch.toLowerCase())
    );

    const filteredItems = items.filter((item) => filterStatus === 'all' || item.status === filterStatus);

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'Shipped':
                return 'bg-purple-100 text-purple-800 border-purple-300';
            case 'Ready to Ship':
                return 'bg-green-100 text-green-800 border-green-300';
            case 'Staging':
                return 'bg-yellow-100 text-yellow-800 border-yellow-300';
            default:
                return 'bg-gray-100 text-gray-800 border-gray-300';
        }
    };

    const stats = {
        total: items.length,
        readyToShip: items.filter((i) => i.status === 'Ready to Ship').length,
        shipped: items.filter((i) => i.status === 'Shipped').length,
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
                                <Truck className="w-6 h-6 text-blue-600" />
                            </div>
                            <div>
                                <h1 className="text-3xl font-bold text-gray-900">Dispatch Staging Area</h1>
                                <p className="text-sm text-gray-600 mt-1">Select a project to view staged items</p>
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

    // Staged items view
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
                            <h1 className="text-3xl font-bold text-gray-900">Dispatch Staging Area</h1>
                            <p className="text-sm text-gray-600 mt-1">{selectedProject.name} • {selectedProject.clientName}</p>
                        </div>
                        <Button variant="outline" onClick={() => setSelectedProject(null)}>
                            <FolderKanban className="w-4 h-4 mr-2" />
                            Change Project
                        </Button>
                    </div>
                </div>

                {loading ? (
                    <div className="flex items-center justify-center py-12">
                        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
                        <span className="ml-2 text-gray-600">Loading staged items...</span>
                    </div>
                ) : (
                    <>
                        {/* Stats */}
                        <div className="grid grid-cols-3 gap-2">
                            <div className="bg-white p-3 rounded-lg border">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-sm text-gray-600">Total Staged</p>
                                        <p className="text-2xl font-bold">{stats.total}</p>
                                    </div>
                                    <Package className="w-8 h-8 text-gray-600" />
                                </div>
                            </div>
                            <div className="bg-white p-3 rounded-lg border">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-sm text-green-600">Ready to Ship</p>
                                        <p className="text-2xl font-bold text-green-900">{stats.readyToShip}</p>
                                    </div>
                                    <CheckCircle className="w-8 h-8 text-green-600" />
                                </div>
                            </div>
                            <div className="bg-white p-3 rounded-lg border">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-sm text-purple-600">Shipped</p>
                                        <p className="text-2xl font-bold text-purple-900">{stats.shipped}</p>
                                    </div>
                                    <Truck className="w-8 h-8 text-purple-600" />
                                </div>
                            </div>
                        </div>

                        {/* Filter */}
                        <div className="bg-white rounded-lg border p-3">
                            <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="px-4 py-2 border rounded-lg">
                                <option value="all">All Status</option>
                                <option value="Staging">Staging</option>
                                <option value="Ready to Ship">Ready to Ship</option>
                                <option value="Shipped">Shipped</option>
                            </select>
                        </div>

                        {/* Staged Items List */}
                        <div className="grid gap-2">
                            {filteredItems.map((item) => (
                                <div key={item.id} className="bg-white rounded-lg border p-3 hover:shadow-lg transition">
                                    <div className="flex items-start gap-2">
                                        <div className={`w-16 h-16 rounded-lg ${item.status === 'Shipped' ? 'bg-purple-500' : item.status === 'Ready to Ship' ? 'bg-green-500' : 'bg-yellow-500'} flex items-center justify-center`}>
                                            <Truck className="w-8 h-8 text-white" />
                                        </div>
                                        <div className="flex-1">
                                            <div className="flex items-start justify-between mb-3">
                                                <div>
                                                    <h3 className="text-xl font-bold">{item.productName}</h3>
                                                    <p className="text-sm text-gray-600">{item.woNumber} - {item.quantity} units</p>
                                                </div>
                                                <span className={`px-3 py-1 text-xs font-medium rounded-full border ${getStatusColor(item.status)}`}>
                                                    {item.status}
                                                </span>
                                            </div>
                                            <div className="grid grid-cols-4 gap-2 mb-3 text-sm">
                                                <div>
                                                    <p className="text-xs text-gray-500">Customer</p>
                                                    <p className="font-medium flex items-center gap-1">
                                                        <User className="w-3 h-3" />
                                                        {item.customerName}
                                                    </p>
                                                </div>
                                                <div>
                                                    <p className="text-xs text-gray-500">Delivery Address</p>
                                                    <p className="font-medium">{item.deliveryAddress}</p>
                                                </div>
                                                <div>
                                                    <p className="text-xs text-gray-500">Staged Date</p>
                                                    <p className="font-medium flex items-center gap-1">
                                                        <Calendar className="w-3 h-3" />
                                                        {item.stagedDate}
                                                    </p>
                                                </div>
                                                <div>
                                                    <p className="text-xs text-gray-500">Transport</p>
                                                    <p className="font-medium">{item.transportMethod}</p>
                                                </div>
                                            </div>
                                            {item.shippingBillNumber && (
                                                <div className="bg-green-50 border border-green-200 rounded p-3 flex items-center gap-2">
                                                    <FileText className="w-4 h-4 text-green-600" />
                                                    <span className="text-sm font-medium text-green-800">
                                                        Shipping Bill: {item.shippingBillNumber}
                                                    </span>
                                                </div>
                                            )}
                                            {(item.status === 'Staging' || item.status === 'Ready to Ship') && (
                                                <div className="mt-3 flex gap-2 border-t pt-3">
                                                    {item.status === 'Staging' && (
                                                        <Button
                                                            size="sm"
                                                            disabled={updatingId === item.id}
                                                            onClick={() => handleAdvanceStatus(item, 'Ready to Ship')}
                                                        >
                                                            <CheckCircle className="w-4 h-4 mr-1" />
                                                            {updatingId === item.id ? 'Updating…' : 'Mark Ready to Ship'}
                                                        </Button>
                                                    )}
                                                    {item.status === 'Ready to Ship' && (
                                                        <Button
                                                            size="sm"
                                                            className="bg-purple-600 hover:bg-purple-700"
                                                            disabled={updatingId === item.id}
                                                            onClick={() => handleAdvanceStatus(item, 'Shipped')}
                                                        >
                                                            <Truck className="w-4 h-4 mr-1" />
                                                            {updatingId === item.id ? 'Shipping…' : 'Mark Shipped'}
                                                        </Button>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}
