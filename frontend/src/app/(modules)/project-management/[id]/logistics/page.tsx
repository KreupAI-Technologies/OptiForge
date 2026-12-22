'use client';

import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { projectManagementService } from '@/services/ProjectManagementService';
import { AttachmentsService } from '@/services/attachments.service';
import { gpsTrackingService, LogisticsShipment, Trace } from '@/services/gps-tracking.service';
import TraceView, { fmt } from '@/components/logistics/TraceView';
import { useToast } from '@/hooks/use-toast';
import {
    Truck,
    User,
    Phone,
    Camera,
    CheckCircle2,
    MapPin,
    Clock,
    ArrowRight,
    Search,
    Navigation,
    ShieldCheck
} from 'lucide-react';

interface CrateRow {
    id: string;
    desc: string;
    weight: string;
}

export default function DispatchControlPage() {
    const { id: projectId } = useParams() as { id: string };
    const { toast } = useToast();
    const [shipments, setShipments] = useState<LogisticsShipment[]>([]);
    const [shipmentId, setShipmentId] = useState<string>('');
    const [trace, setTrace] = useState<Trace | null>(null);
    const [busy, setBusy] = useState(false);
    const [linking, setLinking] = useState<LogisticsShipment[] | null>(null);
    const [newShipment, setNewShipment] = useState<{ originName: string; originAddress: string; destinationName: string; destinationAddress: string } | null>(null);
    const [proofs, setProofs] = useState<number>(0);
    const shipment = shipments.find((s) => s.id === shipmentId) ?? null;
    const status: 'LOADING' | 'IN_TRANSIT' | 'DELIVERED' =
        !shipment || ['Draft', 'Confirmed'].includes(shipment.status)
            ? 'LOADING'
            : shipment.status === 'Delivered' || shipment.status === 'Partially Delivered'
                ? 'DELIVERED'
                : 'IN_TRANSIT';

    const loadShipments = async (keep?: string) => {
        try {
            const rows = await gpsTrackingService.shipments({ projectId });
            setShipments(rows);
            const active = rows.find((r) => r.id === keep) ?? rows.find((r) => !['Cancelled', 'Returned'].includes(r.status)) ?? rows[0];
            setShipmentId(active?.id ?? '');
        } catch { setShipments([]); }
    };

    useEffect(() => { loadShipments(); }, [projectId]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (!shipmentId) { setTrace(null); setProofs(0); return; }
        gpsTrackingService.shipmentTrace(shipmentId).then(setTrace).catch(() => setTrace(null));
        AttachmentsService.list('logistics-shipment-loading', shipmentId).then((a) => setProofs(a.length)).catch(() => setProofs(0));
    }, [shipmentId]);

    const updateTransit = async () => {
        if (!shipment) {
            try {
                const all = await gpsTrackingService.shipments();
                setLinking(all.filter((s) => !s.projectId && !['Delivered', 'Cancelled'].includes(s.status)));
            } catch (e: any) {
                toast({ title: 'Could not load shipments', description: e?.message, variant: 'destructive' });
            }
            return;
        }
        if (siteReady === false && ['Draft', 'Confirmed'].includes(shipment.status)) {
            toast({ title: 'Site is not ready', description: 'Dispatch stays locked until the site readiness checks pass.', variant: 'destructive' });
            return;
        }
        setBusy(true);
        try {
            if (['Draft', 'Confirmed'].includes(shipment.status)) await gpsTrackingService.confirmAndDispatch(shipment);
            else if (shipment.status === 'Dispatched') await gpsTrackingService.markInTransit(shipment.id);
            toast({ title: 'Transit updated' });
            await loadShipments(shipment.id);
            setTrace(await gpsTrackingService.shipmentTrace(shipment.id));
        } catch (e: any) {
            toast({ title: 'Could not update transit', description: e?.response?.data?.message || e?.message, variant: 'destructive' });
        } finally {
            setBusy(false);
        }
    };

    const linkShipment = async (id: string) => {
        try {
            await gpsTrackingService.updateShipment(id, { projectId });
            setLinking(null);
            toast({ title: 'Shipment linked to this project' });
            await loadShipments(id);
        } catch (e: any) {
            toast({ title: 'Could not link the shipment', description: e?.response?.data?.message || e?.message, variant: 'destructive' });
        }
    };

    /** Creates a draft shipment already linked to this project. */
    const createShipment = async () => {
        if (!newShipment) return;
        const f = newShipment;
        if (![f.originName, f.originAddress, f.destinationName, f.destinationAddress].every((v) => v.trim())) {
            toast({ title: 'Fill in where the shipment goes from and to', variant: 'destructive' });
            return;
        }
        setBusy(true);
        try {
            const created = await gpsTrackingService.createShipment({
                shipmentNumber: `SHP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Date.now().toString(36).slice(-5).toUpperCase()}`,
                projectId,
                originName: (f.originName ?? '').trim(),
                originAddress: (f.originAddress ?? '').trim(),
                destinationName: (f.destinationName ?? '').trim(),
                destinationAddress: (f.destinationAddress ?? '').trim(),
            });
            setNewShipment(null);
            setLinking(null);
            toast({ title: `Shipment ${created.shipmentNumber} created for this project` });
            await loadShipments(created.id);
        } catch (e: any) {
            toast({ title: 'Could not create the shipment', description: e?.response?.data?.message || e?.message, variant: 'destructive' });
        } finally {
            setBusy(false);
        }
    };

    const uploadProof = async (files: FileList | null) => {
        if (!files?.length || !shipment) return;
        try {
            for (const f of Array.from(files)) await AttachmentsService.upload(f, 'logistics-shipment-loading', shipment.id);
            setProofs((n) => n + files.length);
            toast({ title: 'Loading proof uploaded' });
        } catch (e: any) {
            toast({ title: 'Upload failed', description: e?.message, variant: 'destructive' });
        }
    };
    const [crates, setCrates] = useState<CrateRow[]>([]);
    const [siteReady, setSiteReady] = useState<boolean | null>(null);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const rows = await projectManagementService.listCrates();
                if (cancelled) return;
                const projectCrates = (Array.isArray(rows) ? rows : [])
                    .filter((c: any) => !c.projectId || c.projectId === projectId)
                    .map((c: any) => ({
                        id: c.crateNumber ?? c.crateCode ?? c.id ?? '',
                        desc: c.description ?? c.contents ?? c.name ?? 'Crate',
                        weight: c.weight != null ? `${c.weight} KG` : (c.grossWeight != null ? `${c.grossWeight} KG` : '-'),
                    }));
                setCrates(projectCrates);
            } catch { if (!cancelled) setCrates([]); }
            try {
                const readiness = await projectManagementService.getInstallationReadiness(projectId);
                if (!cancelled) {
                    const r: any = readiness;
                    if (!r) { setSiteReady(null); }
                    else if (r.ready != null) { setSiteReady(Boolean(r.ready)); }
                    else if (r.isReady != null) { setSiteReady(Boolean(r.isReady)); }
                    else if (r.status != null) { setSiteReady(r.status === 'Ready'); }
                    else { setSiteReady(null); }
                }
            } catch { if (!cancelled) setSiteReady(null); }
        })();
        return () => { cancelled = true; };
    }, [projectId]);

    return (
        <div className="w-full space-y-4 px-3 py-2">
            {/* Header */}
            <div className="flex items-center justify-between bg-white p-4 rounded-xl shadow-sm border border-gray-100">
                <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-indigo-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-indigo-100">
                        <Navigation className="w-6 h-6" />
                    </div>
                    <div>
                        <h1 className="text-xl font-black text-gray-900 leading-none italic uppercase tracking-tighter">Dispatch Control</h1>
                        <p className="text-xs text-gray-400 font-bold mt-1 tracking-widest uppercase">Phase 7.1-7.6 | loading & Transit Management</p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <span className={`text-[10px] font-black uppercase px-3 py-1 rounded-full border ${status === 'IN_TRANSIT' ? 'bg-amber-50 text-amber-600 border-amber-100' :
                            status === 'DELIVERED' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-slate-50 text-slate-400 border-slate-100'
                        }`}>
                        {status}
                    </span>
                    {shipments.length > 1 && (
                        <select value={shipmentId} onChange={(e) => setShipmentId(e.target.value)} className="rounded-lg border px-2 py-1.5 text-xs font-bold">
                            {shipments.map((sh) => <option key={sh.id} value={sh.id}>{sh.shipmentNumber} · {sh.status}</option>)}
                        </select>
                    )}
                    {shipment && ['Dispatched', 'In Transit', 'Out for Delivery'].includes(shipment.status) ? (
                        <Link href={`/logistics/tracking/pod?shipmentId=${shipment.id}`} className="bg-emerald-600 text-white px-4 py-2 rounded-lg text-sm font-bold shadow-lg">
                            {shipment.status === 'Dispatched' ? 'Capture POD' : 'Confirm Delivery'}
                        </Link>
                    ) : null}
                    {(!shipment || ['Draft', 'Confirmed', 'Dispatched'].includes(shipment.status)) && (
                        <button onClick={updateTransit} disabled={busy} className="bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-bold shadow-lg border-b-2 border-slate-950 disabled:opacity-50">
                            {!shipment ? 'Link Shipment' : shipment.status === 'Dispatched' ? 'Mark In Transit' : 'Dispatch'}
                        </button>
                    )}
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Logistics Details */}
                <div className="lg:col-span-2 space-y-6">
                    <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6 space-y-6">
                        <h2 className="text-xs font-black uppercase tracking-[0.2em] text-slate-500 mb-4">Loading bay Verification</h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="p-4 bg-slate-50 rounded-2xl space-y-4">
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-slate-400 shadow-sm border border-gray-100">
                                        <Truck className="w-5 h-5" />
                                    </div>
                                    <div className="space-y-1">
                                        <div className="text-[10px] font-black text-slate-400 uppercase">Vehicle No</div>
                                        <div className="text-xs font-black text-slate-900">{trace?.vehicle || 'Not assigned'}</div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-slate-400 shadow-sm border border-gray-100">
                                        <User className="w-5 h-5" />
                                    </div>
                                    <div className="space-y-1">
                                        <div className="text-[10px] font-black text-slate-400 uppercase">Driver Name</div>
                                        <div className="text-xs font-black text-slate-900">{trace?.driver || 'Not assigned'}</div>
                                    </div>
                                </div>
                            </div>
                            <label className={`p-4 bg-slate-50 rounded-2xl flex flex-col justify-center items-center gap-3 border-2 border-dashed border-gray-200 hover:border-indigo-300 transition-all group ${shipment ? 'cursor-pointer' : 'opacity-50'}`}>
                                <input type="file" accept="image/*,application/pdf" multiple className="hidden" disabled={!shipment} onChange={(e) => uploadProof(e.target.files)} />
                                <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center text-slate-300 group-hover:text-indigo-500 transition-colors shadow-sm">
                                    <Camera className="w-6 h-6" />
                                </div>
                                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{shipment ? `Upload Loading Proof${proofs ? ` (${proofs} uploaded)` : ''}` : 'Link a shipment first'}</span>
                            </label>
                        </div>

                        <div className="space-y-3 pt-4 border-t border-gray-50">
                            <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Crate Checklist</h3>
                            {crates.length === 0 && (
                                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest py-4 text-center">No crates for this project</div>
                            )}
                            {crates.map((crate) => (
                                <div key={crate.id} className="flex items-center justify-between p-4 bg-white rounded-2xl border border-gray-100 hover:shadow-lg hover:shadow-slate-50 transition-all">
                                    <div className="flex items-center gap-4">
                                        <div className="w-8 h-8 bg-slate-100 rounded-lg flex items-center justify-center text-slate-400 font-black text-[10px]">{((crate.id ?? '').split('-')[1] ?? crate.id).slice(0, 3)}</div>
                                        <div>
                                            <div className="text-xs font-black text-slate-900">{crate.desc}</div>
                                            <div className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">{crate.id} • {crate.weight}</div>
                                        </div>
                                    </div>
                                    <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Tracking & Timeline */}
                <div className="space-y-4">
                    <div className="bg-slate-900 rounded-3xl p-6 text-white space-y-6 relative overflow-hidden">
                        <div className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Transit Tracker</div>
                        <div className="space-y-8 relative">
                            <div className="absolute left-4 top-2 bottom-2 w-0.5 bg-slate-800"></div>
                            {[
                                {
                                    label: 'Loaded',
                                    done: status !== 'LOADING',
                                    text: shipment ? (shipment.dispatchedDate || shipment.actualPickupDate ? fmt(shipment.dispatchedDate || shipment.actualPickupDate) : 'Loading in progress') : 'No shipment linked',
                                    icon: <CheckCircle2 className="w-4 h-4" />,
                                    color: 'bg-emerald-500', tone: 'text-emerald-400',
                                },
                                {
                                    label: 'In Transit',
                                    done: status !== 'LOADING',
                                    text: shipment && status !== 'LOADING'
                                        ? (shipment.arrivedAt ? `At site since ${fmt(shipment.arrivedAt)}` : `En-route to ${shipment.destinationName || 'site'}${trace?.distanceRemainingKm != null ? ` · ${trace.distanceRemainingKm} km left` : ''}`)
                                        : 'Not dispatched',
                                    icon: <Clock className="w-4 h-4" />,
                                    color: 'bg-amber-500', tone: 'text-amber-400',
                                },
                                {
                                    label: 'Delivered',
                                    done: status === 'DELIVERED',
                                    text: status === 'DELIVERED'
                                        ? `${fmt(shipment?.actualDeliveryDate)}${shipment?.deliveredToName ? ` · ${shipment.deliveredToName}` : ''}`
                                        : `ETA ${fmt(shipment?.estimatedDeliveryDate || shipment?.plannedDeliveryDate)}`,
                                    icon: <MapPin className="w-4 h-4" />,
                                    color: 'bg-emerald-500', tone: 'text-emerald-400',
                                },
                            ].map((step) => (
                                <div key={step.label} className={`flex gap-6 relative ${step.done ? '' : 'opacity-40'}`}>
                                    <div className={`w-8 h-8 rounded-full flex items-center justify-center z-10 ${step.done ? step.color : 'bg-slate-700'}`}>{step.icon}</div>
                                    <div className="space-y-1">
                                        <div className={`text-[10px] font-black uppercase ${step.done ? step.tone : 'text-slate-400'}`}>{step.label}</div>
                                        <div className="text-xs font-black italic">{step.text}</div>
                                    </div>
                                </div>
                            ))}
                        </div>
                        <div className="absolute bottom-0 right-0 p-8 opacity-5">
                            <Truck className="w-32 h-32" />
                        </div>
                    </div>

                    <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6 space-y-4">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center border border-emerald-100">
                                <ShieldCheck className="w-5 h-5" />
                            </div>
                            <div>
                                <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Site Readiness</h4>
                                <p className="text-xs font-black text-slate-900 italic uppercase tracking-tighter">
                                    {siteReady === true ? 'Verified & Ready' : siteReady === false ? 'Not Ready' : 'Pending Check'}
                                </p>
                            </div>
                        </div>
                        <p className="text-[10px] text-slate-500 leading-relaxed font-bold">
                            {siteReady === true
                                ? 'Site Readiness Portal confirmed all mandatory checks (Phase 7.7) are complete. Dispatch unlocked.'
                                : 'Awaiting Site Readiness Portal confirmation of mandatory checks (Phase 7.7).'}
                        </p>
                    </div>
                </div>
            </div>

            {trace && (
                <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6 space-y-3">
                    <div className="flex items-center justify-between">
                        <h2 className="text-xs font-black uppercase tracking-[0.2em] text-slate-500">Live Tracking · {trace.number}</h2>
                        <Link href={`/logistics/tracking/view/${trace.id}`} className="text-xs font-bold text-indigo-600 hover:underline">Open in Logistics</Link>
                    </div>
                    <TraceView trace={trace} mapHeight={320} />
                </div>
            )}

            {linking && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
                    <div className="w-full max-w-md space-y-3 rounded-xl bg-white p-5">
                        <h3 className="text-lg font-bold">Link a shipment to this project</h3>
                        {linking.length === 0 ? (
                            <p className="text-sm text-gray-500">No unlinked open shipments. Create one for this project below.</p>
                        ) : (
                            <ul className="max-h-72 divide-y overflow-y-auto rounded-lg border">
                                {linking.map((sh) => (
                                    <li key={sh.id} className="flex items-center justify-between px-3 py-2 text-sm">
                                        <span><span className="font-mono font-bold">{sh.shipmentNumber}</span> · {sh.status} · {sh.destinationName || sh.destinationCity || ''}</span>
                                        <button onClick={() => linkShipment(sh.id)} className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-bold text-white">Link</button>
                                    </li>
                                ))}
                            </ul>
                        )}
                        {newShipment && (
                            <div className="space-y-2 rounded-lg border p-3">
                                <p className="text-sm font-semibold">New draft shipment for this project</p>
                                {([
                                    ['originName', 'Ship from (name)'],
                                    ['originAddress', 'Ship from (address)'],
                                    ['destinationName', 'Deliver to (name)'],
                                    ['destinationAddress', 'Deliver to (address)'],
                                ] as const).map(([key, label]) => (
                                    <input
                                        key={key}
                                        aria-label={label}
                                        placeholder={label}
                                        value={newShipment[key]}
                                        onChange={(e) => setNewShipment({ ...newShipment, [key]: e.target.value })}
                                        className="w-full rounded-lg border px-3 py-1.5 text-sm"
                                    />
                                ))}
                                <div className="flex justify-end gap-2">
                                    <button onClick={() => setNewShipment(null)} className="rounded-lg border px-3 py-1 text-xs">Cancel</button>
                                    <button onClick={createShipment} disabled={busy} className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-bold text-white disabled:opacity-50">Create shipment</button>
                                </div>
                            </div>
                        )}
                        <div className="flex justify-between">
                            {!newShipment && (
                                <button
                                    onClick={() => setNewShipment({ originName: '', originAddress: '', destinationName: '', destinationAddress: '' })}
                                    className="rounded-lg border px-4 py-2 text-sm"
                                >
                                    New shipment
                                </button>
                            )}
                            <button onClick={() => { setLinking(null); setNewShipment(null); }} className="rounded-lg border px-4 py-2 text-sm">Close</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
