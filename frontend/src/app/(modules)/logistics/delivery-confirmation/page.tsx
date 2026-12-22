'use client';

export const dynamic = 'force-dynamic';

import { useState, useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import {
    ArrowLeft,
    ArrowRight,
    PackageCheck,
    CheckCircle2,
    Camera,
    FileText,
    Search,
    FolderKanban,
    Building2,
    Loader2,
} from 'lucide-react';
import { projectManagementService, Project } from '@/services/ProjectManagementService';
import { LogisticsService, DeliveryCoordinationDto } from '@/services/logistics.service';
import { gpsTrackingService, LogisticsShipment } from '@/services/gps-tracking.service';
import { SignatureCanvas } from '@/components/logistics/SignaturePad';

interface ProjectInfo {
    id: string;
    name: string;
    clientName: string;
    status: string;
    projectCode?: string;
}

/** Resolve (or create) the DeliveryCoordination record for a project. */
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

interface DeliveryItem {
    id: string;
    packageId: string;
    description: string;
    unit: string;
    quantity: number;
    receivedQty: number;
    damagedQty: number;
    notes: string;
    photos: File[];
}

const conditionOf = (i: DeliveryItem): 'Good' | 'Damaged' | 'Missing' | 'Short' =>
    i.damagedQty > 0 ? 'Damaged' : i.receivedQty === 0 ? 'Missing' : i.receivedQty < i.quantity ? 'Short' : 'Good';

/** Shipments that are on the road and can be received. */
const RECEIVABLE = ['Dispatched', 'In Transit', 'Out for Delivery'];

export default function DeliveryConfirmationPage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { toast } = useToast();

    // Project selection state
    const [projects, setProjects] = useState<ProjectInfo[]>([]);
    const [selectedProject, setSelectedProject] = useState<ProjectInfo | null>(null);
    const [projectSearch, setProjectSearch] = useState('');
    const [isLoadingProjects, setIsLoadingProjects] = useState(true);

    // Page data state
    const [shipments, setShipments] = useState<LogisticsShipment[]>([]);
    const [shipmentId, setShipmentId] = useState<string>('');
    const [deliveryItems, setDeliveryItems] = useState<DeliveryItem[]>([]);
    const [receivedBy, setReceivedBy] = useState('');
    const [designation, setDesignation] = useState('');
    const [sitePhotos, setSitePhotos] = useState<File[]>([]);
    const sig = useRef<HTMLCanvasElement | null>(null);
    const photoInput = useRef<HTMLInputElement | null>(null);
    const itemPhotoInput = useRef<HTMLInputElement | null>(null);
    const [photoFor, setPhotoFor] = useState<string | null>(null);

    const [deliveryConfirmed, setDeliveryConfirmed] = useState(false);
    const [signatureUploaded, setSignatureUploaded] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);

    // The project's shipments; the first one on the road is picked.
    useEffect(() => {
        if (!selectedProject) return;
        let cancelled = false;
        setShipments([]);
        setShipmentId('');
        setDeliveryItems([]);
        setDeliveryConfirmed(false);
        setReceivedBy(selectedProject.clientName === 'Unknown Client' ? '' : selectedProject.clientName);
        gpsTrackingService
            .shipments({ projectId: selectedProject.id })
            .then((rows) => {
                if (cancelled) return;
                const list = Array.isArray(rows) ? rows : [];
                setShipments(list);
                const open = list.find((x) => RECEIVABLE.includes(x.status));
                setShipmentId(open?.id ?? '');
            })
            .catch((e) => !cancelled && setError(e instanceof Error ? e.message : 'Failed to load shipments'));
        return () => { cancelled = true; };
    }, [selectedProject]);

    // Lines of the chosen shipment, counted as fully received until changed.
    useEffect(() => {
        setDeliveryItems([]);
        if (!shipmentId) return;
        let cancelled = false;
        gpsTrackingService
            .shipment(shipmentId)
            .then((sh: any) => {
                if (cancelled) return;
                setDeliveryItems(((sh?.items ?? []) as any[]).map((it) => {
                    const qty = Number(it.shippedQuantity) || Number(it.orderedQuantity) || 0;
                    return {
                        id: String(it.id),
                        packageId: it.itemCode ?? '',
                        description: it.itemName ?? it.itemDescription ?? '',
                        unit: it.unit ?? '',
                        quantity: qty,
                        receivedQty: qty,
                        damagedQty: 0,
                        notes: '',
                        photos: [],
                    };
                }));
            })
            .catch((e) => !cancelled && setError(e instanceof Error ? e.message : 'Failed to load shipment lines'));
        return () => { cancelled = true; };
    }, [shipmentId]);

    const shipment = shipments.find((x) => x.id === shipmentId) ?? null;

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
        toast({ title: 'Project Selected', description: `Viewing delivery confirmation for ${project.name}` });
    };

    const handleChangeProject = () => {
        setSelectedProject(null);
    };

    const filteredProjects = projects.filter(p =>
        (p.name ?? '').toLowerCase().includes(projectSearch.toLowerCase()) ||
        (p.clientName ?? '').toLowerCase().includes(projectSearch.toLowerCase())
    );

    const setQty = (id: string, field: 'receivedQty' | 'damagedQty', value: number) => {
        setDeliveryItems((items) => items.map((item) => {
            if (item.id !== id) return item;
            const v = Math.max(0, Number.isFinite(value) ? value : 0);
            const next = { ...item, [field]: v };
            // Received in good condition plus damaged can never exceed what was shipped.
            if (next.receivedQty + next.damagedQty > next.quantity) {
                if (field === 'receivedQty') next.damagedQty = Math.max(0, next.quantity - v);
                else next.receivedQty = Math.max(0, next.quantity - v);
            }
            return next;
        }));
    };

    const addItemPhotos = (files: FileList | null) => {
        if (!files?.length || !photoFor) return;
        const picked = Array.from(files);
        setDeliveryItems((items) => items.map((i) => (i.id === photoFor ? { ...i, photos: [...i.photos, ...picked] } : i)));
        setPhotoFor(null);
    };

    const clearSignature = () => {
        const c = sig.current;
        c?.getContext('2d')?.clearRect(0, 0, c.width, c.height);
        setSignatureUploaded(false);
    };

    // Evidence belongs to one shipment: switching shipment (or project, which
    // remounts a blank canvas) drops the signature and the site photos, so
    // they can't be filed under the next shipment.
    useEffect(() => {
        clearSignature();
        setSitePhotos([]);
        if (photoInput.current) photoInput.current.value = '';
        if (itemPhotoInput.current) itemPhotoInput.current.value = '';
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [shipmentId, selectedProject]);

    const handleConfirmDelivery = async () => {
        if (!selectedProject || !shipment || submitting) return;
        if (!receivedBy.trim()) {
            toast({ title: 'Enter who received the goods', variant: 'destructive' });
            return;
        }
        setSubmitting(true);
        try {
            let signatureAttachmentId: string | undefined;
            if (signatureUploaded && sig.current) {
                const blob = await new Promise<Blob | null>((r) => sig.current!.toBlob(r, 'image/png'));
                if (blob) {
                    const file = new File([blob], `signature-${shipment.shipmentNumber}.png`, { type: 'image/png' });
                    signatureAttachmentId = (await gpsTrackingService.uploadPodFile(shipment.id, file)).id;
                }
            }
            const photoAttachmentIds: string[] = [];
            for (const f of sitePhotos) photoAttachmentIds.push((await gpsTrackingService.uploadPodFile(shipment.id, f)).id);
            for (const item of deliveryItems) {
                for (const f of item.photos) {
                    const named = new File([f], `${item.packageId}-${f.name}`, { type: f.type });
                    photoAttachmentIds.push((await gpsTrackingService.uploadPodFile(shipment.id, named)).id);
                }
            }
            const short = deliveryItems.filter((i) => conditionOf(i) !== 'Good');
            const saved = await gpsTrackingService.recordPod(shipment.id, {
                receivedByName: receivedBy.trim(),
                receivedByDesignation: designation.trim() || undefined,
                signatureAttachmentId,
                photoAttachmentIds,
                remarks: short.length
                    ? `Exceptions: ${short.map((i) => `${i.packageId} ${conditionOf(i).toLowerCase()}`).join(', ')}`
                    : 'All lines received in good condition',
                lines: deliveryItems.map((i) => ({
                    shipmentItemId: i.id,
                    deliveredQuantity: i.receivedQty,
                    damagedQuantity: i.damagedQty,
                    notes: i.notes || undefined,
                })),
            });
            const coordination = await resolveCoordination(selectedProject);
            await LogisticsService.updateDeliveryCoordination(coordination.id, { status: 'Ready' });
            setShipments((list) => list.map((x) => (x.id === saved.id ? { ...x, status: saved.status } : x)));
            setDeliveryConfirmed(true);
            toast({
                title: saved.status === 'Delivered' ? 'Delivery Confirmed' : 'Partial delivery recorded',
                description: saved.status === 'Delivered'
                    ? `${shipment.shipmentNumber} delivered and signed for`
                    : `${shipment.shipmentNumber}: short or damaged lines raised as a delivery exception`,
                variant: 'success',
            });
        } catch (err: any) {
            toast({
                title: 'Failed to Confirm Delivery',
                description: err?.response?.data?.message || (err instanceof Error ? err.message : 'Could not record delivery confirmation'),
                variant: 'destructive',
            });
        } finally {
            setSubmitting(false);
        }
    };

    const getConditionBadge = (item: DeliveryItem) => {
        const condition = conditionOf(item);
        const styles = {
            'Good': 'bg-green-100 text-green-800 hover:bg-green-100',
            'Short': 'bg-yellow-100 text-yellow-800 hover:bg-yellow-100',
            'Damaged': 'bg-red-100 text-red-800 hover:bg-red-100',
            'Missing': 'bg-gray-100 text-gray-800 hover:bg-gray-100'
        };
        return <Badge className={styles[condition]}>{condition}</Badge>;
    };

    // Project Selection View
    if (!selectedProject) {
        return (
            <div className="w-full h-screen overflow-y-auto bg-gray-50">
                <div className="px-4 py-4 space-y-4">
                    <div className="bg-white rounded-lg border p-4">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-orange-100 rounded-lg flex items-center justify-center">
                                <PackageCheck className="h-5 w-5 text-orange-600" />
                            </div>
                            <div>
                                <h1 className="text-2xl font-bold text-gray-900">Delivery Confirmation</h1>
                                <p className="text-sm text-gray-600">Select a project to confirm delivery</p>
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

                    {error ? (
                        <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-center">
                            <p className="text-red-700 font-medium">Failed to load projects</p>
                            <p className="text-sm text-red-600 mt-1">{error}</p>
                            <Button className="mt-4" variant="outline" onClick={loadProjects}>Retry</Button>
                        </div>
                    ) : isLoadingProjects ? (
                        <div className="flex items-center justify-center py-12">
                            <Loader2 className="h-8 w-8 animate-spin text-orange-600" />
                            <span className="ml-2 text-gray-600">Loading projects...</span>
                        </div>
                    ) : filteredProjects.length === 0 ? (
                        <div className="rounded-lg border bg-white p-12 text-center text-gray-500">
                            No projects found.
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
                                        <Button className="w-full bg-orange-600 hover:bg-orange-700" onClick={(e) => { e.stopPropagation(); handleProjectSelect(project); }}>Select Project</Button>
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
        <div className="w-full py-2 space-y-8">
            <div className="flex justify-between items-center">
                <div className="space-y-1">
                    <h1 className="text-3xl font-bold flex items-center gap-2">
                        <PackageCheck className="h-8 w-8 text-orange-600" />
                        7.8 Delivery Confirmation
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
                        onClick={() => router.push('/logistics/site-notification')}
                        disabled={!deliveryConfirmed}
                    >
                        Next: Site Notification <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                </div>
            </div>

            {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2 rounded-lg text-sm">{error}</div>
            )}

            {/* Delivery Summary */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="text-sm font-medium text-muted-foreground">Total Items</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{deliveryItems.length}</div>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="text-sm font-medium text-muted-foreground">Received</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-green-600">
                            {deliveryItems.filter(i => i.receivedQty > 0).length}
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="text-sm font-medium text-muted-foreground">Damaged</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-red-600">
                            {deliveryItems.filter(i => i.damagedQty > 0).length}
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="text-sm font-medium text-muted-foreground">Short / Missing</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-gray-600">
                            {deliveryItems.filter(i => conditionOf(i) === 'Missing' || conditionOf(i) === 'Short').length}
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Shipment */}
            <Card>
                <CardHeader>
                    <CardTitle>Shipment</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                    {shipments.length === 0 ? (
                        <p className="text-muted-foreground">No shipment is linked to this project yet. Create and dispatch one from Logistics → Shipments.</p>
                    ) : (
                        <select
                            value={shipmentId}
                            onChange={(e) => { setShipmentId(e.target.value); setDeliveryConfirmed(false); }}
                            className="border rounded px-3 py-2 w-full md:w-auto"
                        >
                            <option value="">Select a shipment…</option>
                            {shipments.map((x) => (
                                <option key={x.id} value={x.id}>
                                    {x.shipmentNumber} · {x.status} · {x.destinationName}
                                </option>
                            ))}
                        </select>
                    )}
                    {shipment && !RECEIVABLE.includes(shipment.status) && !deliveryConfirmed && (
                        <p className="text-amber-700">This shipment is {shipment.status}; only a dispatched shipment can be received.</p>
                    )}
                </CardContent>
            </Card>

            {/* Package Checklist */}
            <Card>
                <CardHeader>
                    <CardTitle>Package Receipt Verification</CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="rounded-md border">
                        <table className="w-full text-sm text-left">
                            <thead className="bg-muted/50 text-muted-foreground">
                                <tr>
                                    <th className="p-4 font-medium">Item</th>
                                    <th className="p-4 font-medium">Description</th>
                                    <th className="p-4 font-medium">Shipped</th>
                                    <th className="p-4 font-medium">Received (good)</th>
                                    <th className="p-4 font-medium">Damaged</th>
                                    <th className="p-4 font-medium">Condition</th>
                                    <th className="p-4 font-medium">Notes</th>
                                    <th className="p-4 font-medium text-right">Photos</th>
                                </tr>
                            </thead>
                            <tbody>
                                {deliveryItems.length === 0 && (
                                    <tr><td colSpan={8} className="p-4 text-center text-muted-foreground">No lines on this shipment.</td></tr>
                                )}
                                {deliveryItems.map((item) => (
                                    <tr key={item.id} className="border-t hover:bg-muted/50">
                                        <td className="p-4 font-medium">{item.packageId}</td>
                                        <td className="p-4">{item.description}</td>
                                        <td className="p-4">{item.quantity} {item.unit}</td>
                                        <td className="p-4">
                                            <input type="number" min={0} max={item.quantity} value={item.receivedQty}
                                                onChange={(e) => setQty(item.id, 'receivedQty', Number(e.target.value))}
                                                className="w-20 text-sm border rounded px-2 py-1" />
                                        </td>
                                        <td className="p-4">
                                            <input type="number" min={0} max={item.quantity} value={item.damagedQty}
                                                onChange={(e) => setQty(item.id, 'damagedQty', Number(e.target.value))}
                                                className="w-20 text-sm border rounded px-2 py-1" />
                                        </td>
                                        <td className="p-4">{getConditionBadge(item)}</td>
                                        <td className="p-4">
                                            <input value={item.notes} placeholder="e.g. crate dented"
                                                onChange={(e) => setDeliveryItems((items) => items.map((i) => (i.id === item.id ? { ...i, notes: e.target.value } : i)))}
                                                className="w-40 text-sm border rounded px-2 py-1" />
                                        </td>
                                        <td className="p-4 text-right">
                                            <Button size="sm" variant="ghost" onClick={() => { setPhotoFor(item.id); itemPhotoInput.current?.click(); }}>
                                                <Camera className="h-4 w-4" />
                                                {(item.photos ?? []).length > 0 && <span className="ml-1 text-xs">{(item.photos ?? []).length}</span>}
                                            </Button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        <input ref={itemPhotoInput} type="file" accept="image/*" capture="environment" multiple className="hidden"
                            onChange={(e) => { addItemPhotos(e.target.files); e.target.value = ''; }} />
                    </div>
                </CardContent>
            </Card>

            {/* Signature & POD */}
            <Card>
                <CardHeader>
                    <CardTitle>Proof of Delivery (POD)</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        <label className="text-sm">
                            <span className="block font-medium mb-1">Received by *</span>
                            <input value={receivedBy} onChange={(e) => setReceivedBy(e.target.value)} className="w-full border rounded px-3 py-2" />
                        </label>
                        <label className="text-sm">
                            <span className="block font-medium mb-1">Designation</span>
                            <input value={designation} onChange={(e) => setDesignation(e.target.value)} className="w-full border rounded px-3 py-2" />
                        </label>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        <div className="space-y-2">
                            <div className="text-sm font-medium flex justify-between items-center">
                                <span>Customer Signature{shipment?.requiresSignature ? ' *' : ''}</span>
                                <Button size="sm" variant="ghost" onClick={clearSignature}>Clear</Button>
                            </div>
                            <SignatureCanvas ref={sig} onChange={(dirty) => dirty && !signatureUploaded && setSignatureUploaded(true)} />
                            {signatureUploaded && (
                                <div className="text-green-600 flex items-center gap-2 text-sm">
                                    <CheckCircle2 className="h-4 w-4" /> Signature captured
                                </div>
                            )}
                        </div>
                        <div className="space-y-2">
                            <div className="text-sm font-medium">Delivery Photos</div>
                            <div className="border-2 border-dashed rounded-lg p-8 text-center">
                                <Button variant="outline" onClick={() => photoInput.current?.click()}>
                                    <Camera className="mr-2 h-4 w-4" />
                                    Upload Photos
                                </Button>
                                <input ref={photoInput} type="file" accept="image/*" multiple className="hidden"
                                    onChange={(e) => { const f = e.target.files; if (f?.length) setSitePhotos((p) => [...p, ...Array.from(f)]); e.target.value = ''; }} />
                                <p className="text-xs text-muted-foreground mt-2">
                                    {sitePhotos.length ? `${sitePhotos.length} photo(s): ${sitePhotos.map((f) => f.name).join(', ')}` : 'Site photos for documentation'}
                                </p>
                            </div>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Confirmation */}
            <div className="flex justify-end">
                {!deliveryConfirmed ? (
                    <Button
                        onClick={handleConfirmDelivery}
                        disabled={
                            !shipment || !RECEIVABLE.includes(shipment.status) || !receivedBy.trim() ||
                            (shipment.requiresSignature && !signatureUploaded) || deliveryItems.length === 0 || submitting
                        }
                        size="lg"
                    >
                        {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
                        Confirm Delivery & Unloading
                    </Button>
                ) : (
                    <Card className="flex-1 border-l-4 border-l-green-500 bg-green-50">
                        <CardContent className="pt-6 flex items-center justify-between">
                            <div className="flex items-center gap-2 text-green-600">
                                <CheckCircle2 className="h-5 w-5" />
                                <span className="font-medium">
                                    {shipment?.status === 'Partially Delivered' ? 'Partial delivery recorded; exceptions raised' : 'Delivery confirmed successfully'}
                                </span>
                            </div>
                            <Button onClick={() => router.push('/logistics/site-notification')}>
                                Notify Installation Team <ArrowRight className="ml-2 h-4 w-4" />
                            </Button>
                        </CardContent>
                    </Card>
                )}
            </div>
        </div>
    );
}
