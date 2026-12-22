'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    Home,
    Camera,
    CheckCircle2,
    Zap,
    Construction,
    ShieldCheck,
    ArrowLeft,
    Share2,
    Loader2,
    Plus,
} from 'lucide-react';
import { useParams, useRouter } from 'next/navigation';
import { projectManagementService } from '@/services/ProjectManagementService';
import { AttachmentsService } from '@/services/attachments.service';
import { Shell } from '@/components/sales/DialogShell';
import { useToast } from '@/hooks/use-toast';

type ReadinessStatus = 'ready' | 'not_ready' | 'waiting';

interface ReadinessCheck {
    id: string;
    title: string;
    status: ReadinessStatus;
    desc: string;
    photos: string[];
    verifiedBy: string | null;
}

const STATUS_LABEL: Record<ReadinessStatus, string> = {
    ready: 'Ready',
    not_ready: 'Not Ready',
    waiting: 'Awaiting Check',
};

/** Readiness photos are linked to the readiness check in the attachments module. */
const PHOTO_ENTITY = 'site-readiness';

const errorText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

export default function SiteReadinessPortal() {
    const params = useParams();
    const router = useRouter();
    const projectId = String(params?.id ?? '');
    const { toast } = useToast();

    const [checks, setChecks] = useState<ReadinessCheck[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [busyCheck, setBusyCheck] = useState<string | null>(null);

    const [attendOpen, setAttendOpen] = useState(false);
    const [attend, setAttend] = useState({ manpowerCount: '', notes: '' });
    const [addOpen, setAddOpen] = useState(false);
    const [newItem, setNewItem] = useState('');
    const [dialogBusy, setDialogBusy] = useState(false);
    const [dialogError, setDialogError] = useState<string | null>(null);

    const fileInputRef = useRef<HTMLInputElement>(null);
    const photoCheckRef = useRef<ReadinessCheck | null>(null);

    const mapCheck = (r: any): ReadinessCheck => ({
        id: String(r.id),
        title: r.item ?? r.title ?? 'Untitled Check',
        status: (r.status ?? 'waiting') as ReadinessStatus,
        desc: r.notes ?? '',
        photos: Array.isArray(r.photos) ? r.photos : [],
        verifiedBy: r.verifiedBy ?? null,
    });

    const load = useCallback(async () => {
        if (!projectId) { setIsLoading(false); return; }
        setIsLoading(true);
        setLoadError(null);
        try {
            const raw = await projectManagementService.getInstallationReadiness(projectId);
            setChecks((raw || []).map(mapCheck));
        } catch (e) {
            setLoadError(errorText(e, 'Failed to load'));
            setChecks([]);
        } finally {
            setIsLoading(false);
        }
    }, [projectId]);

    useEffect(() => { load(); }, [load]);

    const replaceCheck = (row: any) => {
        const c = mapCheck(row);
        setChecks((prev) => prev.map((p) => (p.id === c.id ? c : p)));
    };

    const toggleReady = async (check: ReadinessCheck) => {
        const status: ReadinessStatus = check.status === 'ready' ? 'not_ready' : 'ready';
        setBusyCheck(check.id);
        try {
            replaceCheck(await projectManagementService.updateInstallationReadiness(check.id, { status }));
            toast({ title: status === 'ready' ? 'Check verified' : 'Check reopened', description: check.title });
        } catch (e) {
            toast({ variant: 'destructive', title: 'Update failed', description: errorText(e, 'Could not update the check.') });
        } finally {
            setBusyCheck(null);
        }
    };

    const pickPhoto = (check: ReadinessCheck) => {
        photoCheckRef.current = check;
        fileInputRef.current?.click();
    };

    const onPhotoChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const check = photoCheckRef.current;
        const files = Array.from(e.target.files ?? []);
        e.target.value = '';
        if (!check || files.length === 0) return;
        setBusyCheck(check.id);
        try {
            const uploaded = await Promise.all(files.map((f) => AttachmentsService.upload(f, PHOTO_ENTITY, check.id)));
            replaceCheck(await projectManagementService.updateInstallationReadiness(check.id, {
                photos: [...check.photos, ...uploaded.map((a) => a.id)],
            }));
            toast({ title: 'Photo added', description: `${files.length} photo(s) attached to ${check.title}` });
        } catch (err) {
            toast({ variant: 'destructive', title: 'Upload failed', description: errorText(err, 'Could not upload the photo.') });
        } finally {
            setBusyCheck(null);
        }
    };

    const share = async () => {
        const url = window.location.href;
        try {
            if (navigator.share) {
                await navigator.share({ title: 'Site readiness', url });
            } else {
                await navigator.clipboard.writeText(url);
                toast({ title: 'Link copied', description: 'Site readiness link copied to clipboard.' });
            }
        } catch {
            /* user cancelled the share sheet */
        }
    };

    const addCheck = async () => {
        if (newItem.trim().length < 2) { setDialogError('Enter the check to add.'); return; }
        setDialogBusy(true);
        setDialogError(null);
        try {
            const row = await projectManagementService.addInstallationReadinessCheck(projectId, { item: newItem.trim() });
            setChecks((prev) => [...prev, mapCheck(row)]);
            setAddOpen(false);
            setNewItem('');
        } catch (e) {
            setDialogError(errorText(e, 'Could not add the check.'));
        } finally {
            setDialogBusy(false);
        }
    };

    const confirmAttendance = async () => {
        setDialogBusy(true);
        setDialogError(null);
        try {
            const manpower = attend.manpowerCount === '' ? undefined : Number(attend.manpowerCount);
            await projectManagementService.confirmSiteAttendance(projectId, {
                manpowerCount: manpower,
                notes: (attend.notes ?? '').trim() || undefined,
            });
            toast({ title: 'Attendance confirmed', description: 'Recorded in the daily installation report.' });
            setAttendOpen(false);
            setAttend({ manpowerCount: '', notes: '' });
        } catch (e) {
            setDialogError(errorText(e, 'Could not confirm attendance.'));
        } finally {
            setDialogBusy(false);
        }
    };

    const readyCount = checks.filter((c) => c.status === 'ready').length;
    const allReady = checks.length > 0 && readyCount === checks.length;

    return (
        <div className="w-full max-w-2xl mx-auto space-y-4 px-3 py-4">
            <input ref={fileInputRef} type="file" accept="image/*" capture="environment" multiple className="hidden" onChange={onPhotoChosen} />

            <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-4">
                    <button
                        onClick={() => router.push(`/project-management/${projectId}/dashboard`)}
                        aria-label="Back to project"
                        className="p-2 hover:bg-slate-100 rounded-full transition-all text-slate-400"
                    >
                        <ArrowLeft className="w-5 h-5" />
                    </button>
                    <div>
                        <h1 className="text-xl font-black text-slate-900 leading-none italic uppercase tracking-tighter">Site Readiness</h1>
                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Field Verification Portal | Phase 7.7</p>
                    </div>
                </div>
                <div className="flex gap-2">
                    <button
                        onClick={() => { setDialogError(null); setAddOpen(true); }}
                        aria-label="Add readiness check"
                        className="p-2 bg-white border border-gray-100 rounded-xl shadow-sm text-slate-400"
                    >
                        <Plus className="w-4 h-4" />
                    </button>
                    <button onClick={share} aria-label="Share readiness link" className="p-2 bg-white border border-gray-100 rounded-xl shadow-sm text-slate-400">
                        <Share2 className="w-4 h-4" />
                    </button>
                </div>
            </div>

            {/* Overall Status Card */}
            <div className="bg-slate-900 rounded-3xl p-6 text-white relative overflow-hidden">
                <div className="flex justify-between items-center relative z-10">
                    <div className="space-y-1">
                        <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Global Site Status</div>
                        <div className={`text-2xl font-black italic uppercase tracking-tighter ${allReady ? 'text-emerald-400' : 'text-amber-500'}`}>
                            {allReady ? 'Site Ready' : `Awaiting Readiness (${readyCount}/${checks.length})`}
                        </div>
                    </div>
                    <div className="w-12 h-12 bg-slate-800 rounded-2xl flex items-center justify-center border border-slate-700">
                        <Construction className="w-6 h-6 text-amber-400" />
                    </div>
                </div>
                <p className="text-[10px] text-slate-400 font-bold mt-4 relative z-10 uppercase tracking-widest">
                    Dispatch [Phase 7.1] is locked until 100% readiness is achieved.
                </p>
                <div className="absolute top-0 right-0 p-8 opacity-5">
                    <ShieldCheck className="w-24 h-24" />
                </div>
            </div>

            {isLoading && (
                <div className="flex items-center gap-2 text-slate-400 text-xs font-black uppercase tracking-widest py-8 justify-center">
                    <Loader2 className="w-4 h-4 animate-spin" /> Loading readiness checks...
                </div>
            )}
            {loadError && !isLoading && (
                <div className="bg-rose-50 border border-rose-100 text-rose-600 rounded-2xl p-4 text-[10px] font-black uppercase tracking-widest">
                    {loadError}
                </div>
            )}
            {!isLoading && !loadError && checks.length === 0 && (
                <div className="bg-white border border-gray-100 text-slate-400 rounded-2xl p-6 text-center text-[10px] font-black uppercase tracking-widest">
                    No readiness checks found
                </div>
            )}

            {/* Readiness Checklist */}
            <div className="space-y-4">
                {checks.map((check) => {
                    const ready = check.status === 'ready';
                    const busy = busyCheck === check.id;
                    return (
                        <div key={check.id} className={`bg-white rounded-3xl border transition-all p-6 ${ready ? 'border-gray-100' : 'border-amber-200 bg-amber-50/20 shadow-lg shadow-amber-50'}`}>
                            <div className="flex justify-between items-start mb-4">
                                <div className="flex items-center gap-4">
                                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${ready ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-100 text-amber-600'}`}>
                                        {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : check.title.includes('Power') ? <Zap className="w-5 h-5" /> : <Home className="w-5 h-5" />}
                                    </div>
                                    <div>
                                        <h3 className="text-sm font-black text-slate-900 uppercase italic tracking-tight">{check.title}</h3>
                                        <span className={`text-[8px] font-black uppercase inline-block px-1.5 py-0.5 rounded mt-1 ${ready ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-100 text-amber-700 font-black'}`}>
                                            {STATUS_LABEL[check.status] ?? check.status}
                                        </span>
                                        {ready && check.verifiedBy && (
                                            <span className="text-[8px] font-bold text-slate-400 ml-2">by {check.verifiedBy}</span>
                                        )}
                                        {(check.photos ?? []).length > 0 && (
                                            <span className="text-[8px] font-bold text-indigo-500 ml-2">{(check.photos ?? []).length} photo(s)</span>
                                        )}
                                    </div>
                                </div>
                                <div className="flex gap-2">
                                    <button
                                        disabled={busy}
                                        onClick={() => pickPhoto(check)}
                                        aria-label="Add photo"
                                        className="p-2 bg-slate-50 border border-gray-100 rounded-lg text-slate-400 disabled:opacity-50"
                                    >
                                        <Camera className="w-4 h-4" />
                                    </button>
                                    <button
                                        disabled={busy}
                                        onClick={() => toggleReady(check)}
                                        aria-label={ready ? 'Mark not ready' : 'Mark ready'}
                                        className={`p-2 border rounded-lg disabled:opacity-50 ${ready ? 'bg-emerald-50 border-emerald-100 text-emerald-600' : 'bg-slate-50 border-gray-100 text-slate-400'}`}
                                    >
                                        <CheckCircle2 className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>
                            {check.desc && <p className="text-[10px] text-slate-500 font-bold leading-relaxed">{check.desc}</p>}
                        </div>
                    );
                })}
            </div>

            <button
                onClick={() => { setDialogError(null); setAttendOpen(true); }}
                disabled={!allReady}
                title={allReady ? undefined : 'Every readiness check must be ready first'}
                className="w-full py-4 bg-slate-900 text-white rounded-2xl text-xs font-black uppercase tracking-widest shadow-xl shadow-slate-100 transition-all hover:bg-slate-800 disabled:opacity-50"
            >
                Confirm Site Attendance
            </button>

            {attendOpen && (
                <Shell
                    title="Confirm site attendance"
                    subtitle="Recorded in today's installation report"
                    onClose={() => setAttendOpen(false)}
                    onSubmit={confirmAttendance}
                    submitLabel="Confirm attendance"
                    busy={dialogBusy}
                    error={dialogError}
                >
                    <label className="block text-sm text-gray-700">
                        Crew on site
                        <input
                            type="number"
                            min={0}
                            value={attend.manpowerCount}
                            onChange={(e) => setAttend({ ...attend, manpowerCount: e.target.value })}
                            placeholder="Defaults to the assigned team size"
                            className="mt-1 w-full border rounded-lg px-3 py-2 text-sm"
                        />
                    </label>
                    <label className="block text-sm text-gray-700">
                        Notes
                        <textarea
                            value={attend.notes}
                            onChange={(e) => setAttend({ ...attend, notes: e.target.value })}
                            rows={3}
                            className="mt-1 w-full border rounded-lg px-3 py-2 text-sm"
                        />
                    </label>
                </Shell>
            )}

            {addOpen && (
                <Shell
                    title="Add readiness check"
                    onClose={() => setAddOpen(false)}
                    onSubmit={addCheck}
                    submitLabel="Add check"
                    busy={dialogBusy}
                    error={dialogError}
                >
                    <label className="block text-sm text-gray-700">
                        Check
                        <input
                            value={newItem}
                            onChange={(e) => setNewItem(e.target.value)}
                            placeholder="e.g. Ceiling height verified"
                            className="mt-1 w-full border rounded-lg px-3 py-2 text-sm"
                            required
                        />
                    </label>
                </Shell>
            )}
        </div>
    );
}
