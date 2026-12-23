'use client';

import { dateText } from '@/lib/date-text';
import React, { useState, useEffect, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
    Camera,
    Clipboard,
    Save,
    MapPin,
    ArrowLeft,
    ChevronDown,
    Plus,
    Trash2,
    Calendar,
    User,
    CheckCircle2,
    Loader2
} from 'lucide-react';
import { AttachmentsService } from '@/services/attachments.service';
import { apiErrorMessage, pmSiteSurvey, type SiteSurveyRecord } from '@/services/pm-execution.service';

const DEFAULT_DIMENSIONS: SurveyField[] = [
    { label: 'Left Wall Length (mm)', value: '' },
    { label: 'Right Wall Length (mm)', value: '' },
    { label: 'Ceiling Height (mm)', value: '' },
    { label: 'Window Sill Height (mm)', value: '' },
];

interface SurveyField {
    label: string;
    value: string;
}

export default function SiteAssessmentPage() {
    const params = useParams();
    const id = String(params?.id ?? '');
    const projectId = id;
    const [activeSection, setActiveSection] = useState('dimensions');

    const sections = [
        { id: 'dimensions', label: 'Wall Dimensions', icon: Clipboard },
        { id: 'mep', label: 'Plumbing & Electrical', icon: MapPin },
        { id: 'photos', label: 'Site Photos', icon: Camera },
    ];

    const router = useRouter();
    const [survey, setSurvey] = useState<SiteSurveyRecord | null>(null);
    const [dimensions, setDimensions] = useState<SurveyField[]>(DEFAULT_DIMENSIONS);
    const [points, setPoints] = useState<Array<{ label: string; location: string }>>([]);
    const [photoIds, setPhotoIds] = useState<string[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    const photoInput = useRef<HTMLInputElement>(null);
    const readOnly = survey?.status === 'submitted';

    const apply = (s: SiteSurveyRecord | null) => {
        setSurvey(s);
        const dims = s?.measurements?.dimensions;
        setDimensions(Array.isArray(dims) && dims.length ? dims.map((d) => ({ label: d.label, value: String(d.value ?? '') })) : DEFAULT_DIMENSIONS);
        setPoints(Array.isArray(s?.measurements?.plumbingPoints) ? s!.measurements.plumbingPoints! : []);
        setPhotoIds(s?.photoIds ?? []);
    };

    useEffect(() => {
        let cancelled = false;
        (async () => {
            if (!projectId) { setIsLoading(false); return; }
            setIsLoading(true);
            setLoadError(null);
            try {
                const rows = await pmSiteSurvey.list(projectId);
                // Continue the open draft if there is one, else show the latest submitted survey.
                const current = rows.find((r) => r.status === 'draft') ?? rows[0] ?? null;
                if (!cancelled) apply(current);
            } catch (e) {
                if (!cancelled) setLoadError(apiErrorMessage(e, 'Failed to load'));
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        })();
        return () => { cancelled = true; };
    }, [projectId]);

    const payload = (ids = photoIds) => ({
        measurements: { dimensions, plumbingPoints: points },
        photoIds: ids,
    });

    /** Save the draft, creating it on first save. Returns the saved record. */
    const saveDraft = async (ids = photoIds): Promise<SiteSurveyRecord | null> => {
        setSaving(true);
        setLoadError(null);
        try {
            const saved = survey && survey.status === 'draft'
                ? await pmSiteSurvey.save(survey.id, payload(ids))
                : await pmSiteSurvey.createDraft({ projectId, ...payload(ids) });
            apply(saved);
            setNotice('Draft saved.');
            return saved;
        } catch (e) {
            setLoadError(apiErrorMessage(e, 'Save failed'));
            return null;
        } finally {
            setSaving(false);
        }
    };

    const submit = async () => {
        const saved = await saveDraft();
        if (!saved) return;
        setSaving(true);
        try {
            apply(await pmSiteSurvey.submit(saved.id));
            setNotice('Survey submitted.');
        } catch (e) {
            setLoadError(apiErrorMessage(e, 'Submit failed'));
        } finally {
            setSaving(false);
        }
    };

    const startNew = () => { apply(null); setNotice(null); };

    const addDimension = () => {
        const label = window.prompt('Measurement name (e.g. Back Wall Length (mm))');
        if (label?.trim()) setDimensions((d) => [...d, { label: label.trim(), value: '' }]);
    };

    const addPoint = () => {
        const label = window.prompt('Plumbing point (e.g. Main Drain Inlet)');
        if (!label?.trim()) return;
        const location = window.prompt('Location / offset (e.g. 450mm from CNR-1)') ?? '';
        setPoints((p) => [...p, { label: label.trim(), location: location.trim() }]);
    };

    const uploadPhoto = async (files: FileList | null) => {
        const file = files?.[0];
        if (!file) return;
        setSaving(true);
        try {
            const stored = await AttachmentsService.upload(file, 'site-survey', projectId);
            await saveDraft([...photoIds, stored.id]);
        } catch (e) {
            setLoadError(apiErrorMessage(e, 'Photo upload failed'));
        } finally {
            setSaving(false);
            if (photoInput.current) photoInput.current.value = '';
        }
    };

    const removePhoto = async (photoId: string) => {
        if (!window.confirm('Remove this photo?')) return;
        const next = photoIds.filter((p) => p !== photoId);
        const saved = await saveDraft(next);
        if (saved) AttachmentsService.remove(photoId).catch(() => undefined);
    };

    return (
        <div className="w-full bg-slate-50 min-h-screen pb-3">
            {/* Mobile Header */}
            <div className="bg-slate-900 p-3 sticky top-0 z-10 safe-top">
                <div className="flex items-center gap-3">
                    <button onClick={() => router.back()} className="text-white hover:bg-white/10 p-2 rounded-lg"><ArrowLeft className="w-4 h-4" /></button>
                    <div>
                        <h1 className="text-xl font-semibold text-white italic leading-none">Site Survey</h1>
                        <p className="text-xs text-blue-300 font-semibold mt-1 capitalize">{id}</p>
                    </div>
                </div>
            </div>

            {/* Sticky Section Tabs (Mobile Optimized) */}
            <div className="bg-white border-b border-gray-200 sticky top-[68px] z-10 flex overflow-x-auto no-scrollbar px-3 py-2 gap-3">
                {sections.map(s => (
                    <button
                        key={s.id}
                        onClick={() => setActiveSection(s.id)}
                        className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold uppercase whitespace-nowrap border ${activeSection === s.id ? 'bg-blue-600 text-white border-blue-600' : 'bg-gray-50 text-gray-500 border-gray-100'
                            }`}
                    >
                        <s.icon className="w-3.5 h-3.5" />
                        {s.label}
                    </button>
                ))}
            </div>

            <div className="p-3 max-w-2xl mx-auto space-y-2">
                {/* Meta Info */}
                <div className="bg-white p-3 rounded-lg border border-gray-100 grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                        <label className="text-xs font-semibold text-gray-400 block">Engineer</label>
                        <div className="flex items-center gap-2">
                            <User className="w-3.5 h-3.5 text-blue-500" />
                            <span className="text-xs font-semibold text-gray-700">{survey?.performedBy || 'You (on save)'}</span>
                        </div>
                    </div>
                    <div className="space-y-1">
                        <label className="text-xs font-semibold text-gray-400 block">Survey Date</label>
                        <div className="flex items-center gap-2">
                            <Calendar className="w-3.5 h-3.5 text-blue-500" />
                            <span className="text-xs font-semibold text-gray-700">{survey?.date ? dateText(survey.date) : 'Today'}</span>
                        </div>
                    </div>
                </div>

                {notice && <div className="bg-emerald-50 border border-emerald-100 text-emerald-700 rounded-lg p-3 text-xs font-semibold capitalize">{notice}</div>}
                {readOnly && (
                    <div className="bg-blue-50 border border-blue-100 text-blue-700 rounded-lg p-3 text-xs font-semibold flex items-center justify-between capitalize">
                        <span className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4" /> Submitted survey (read-only)</span>
                        <button onClick={startNew} className="underline">Start new survey</button>
                    </div>
                )}
                {/* Section Content */}
                {activeSection === 'dimensions' && (
                    <div className="space-y-3 animate-in fade-in slide-in-from-bottom-2 duration-300">
                        <div className="bg-white rounded-lg border border-gray-100 overflow-hidden">
                            <div className="p-3 bg-gray-50/50 border-b border-gray-100 flex items-center justify-between">
                                <h3 className="text-sm font-semibold text-slate-800">Critical Boundaries</h3>
                                <button onClick={addDimension} disabled={readOnly} title="Add measurement" className="disabled:opacity-30"><Plus className="w-4 h-4 text-blue-600" /></button>
                            </div>
                            <div className="p-3 space-y-3">
                                {isLoading && (
                                    <div className="flex items-center gap-2 text-slate-400 text-xs font-semibold py-2 justify-center capitalize">
                                        <Loader2 className="w-4 h-4 animate-spin" /> Loading survey...
                                    </div>
                                )}
                                {loadError && !isLoading && (
                                    <div className="bg-rose-50 border border-rose-100 text-rose-600 rounded-lg p-3 text-xs font-semibold capitalize">
                                        {loadError}
                                    </div>
                                )}
                                {dimensions.map((field, idx) => (
                                    <div key={idx} className="relative">
                                        <input
                                            type="number"
                                            value={field.value}
                                            disabled={readOnly}
                                            onChange={(e) => setDimensions((d) => d.map((f, i) => (i === idx ? { ...f, value: e.target.value } : f)))}
                                            className="h-8 w-full bg-slate-50 rounded border border-gray-300 px-2 text-sm"
                                        />
                                        <span className="absolute top-2 left-4 text-xs font-semibold text-gray-400 capitalize">{field.label}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {activeSection === 'mep' && (
                    <div className="space-y-2 animate-in fade-in slide-in-from-bottom-2 duration-300">
                        <div className="bg-white rounded-lg border border-gray-100 p-3">
                            <h3 className="text-sm font-semibold text-slate-800 mb-2">Plumbing Points</h3>
                            <div className="space-y-2">
                                {points.length === 0 && <p className="text-xs font-semibold text-gray-400 text-center">No plumbing points recorded.</p>}
                                {points.map((pt, i) => (
                                    <div key={i} className="p-3 bg-blue-50/50 border border-blue-100 rounded-lg flex items-center justify-between">
                                        <div className="flex items-center gap-3">
                                            <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-semibold text-xs">P{i + 1}</div>
                                            <div>
                                                <div className="text-xs font-semibold text-gray-900">{pt.label}</div>
                                                <div className="text-xs text-gray-500 mt-0.5">{pt.location}</div>
                                            </div>
                                        </div>
                                        <button onClick={() => setPoints((p) => p.filter((_, j) => j !== i))} disabled={readOnly} title="Remove" className="disabled:opacity-30"><Trash2 className="w-4 h-4 text-gray-300" /></button>
                                    </div>
                                ))}
                                <button onClick={addPoint} disabled={readOnly} className="disabled:opacity-40 w-full py-4 border-2 border-dashed border-gray-200 rounded-lg flex items-center justify-center gap-2 text-xs font-semibold text-gray-400 hover:border-blue-300 hover:text-blue-500 capitalize">
                                    <Plus className="w-4 h-4" />
                                    Add Plumbing Point
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {activeSection === 'photos' && (
                    <div className="grid grid-cols-2 gap-3 animate-in fade-in slide-in-from-bottom-2 duration-300">
                        <input ref={photoInput} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => uploadPhoto(e.target.files)} />
                        <button
                            onClick={() => photoInput.current?.click()}
                            disabled={readOnly || saving}
                            className="aspect-square bg-slate-200 rounded-lg border-2 border-dashed border-gray-300 flex flex-col items-center justify-center gap-2 text-gray-500 hover:bg-slate-300 disabled:opacity-50"
                        >
                            <Camera className="w-5 h-5" />
                            <span className="text-xs font-semibold capitalize">{saving ? 'Uploading…' : 'Take Photo'}</span>
                        </button>
                        {photoIds.map((pid, i) => (
                            <div key={pid} className="aspect-square bg-white rounded-lg border border-gray-100 p-1 group relative">
                                <img src={AttachmentsService.downloadUrl(pid)} alt={`Site photo ${i + 1}`} className="w-full h-full object-cover rounded-lg" />
                                {!readOnly && (
                                    <div className="absolute top-2 right-2 flex gap-1">
                                        <button onClick={() => removePhoto(pid)} title="Remove photo" className="p-1.5 bg-white rounded-lg text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
                                    </div>
                                )}
                                <div className="absolute bottom-1.5 left-1.5 right-1.5 p-1.5 bg-black/60 rounded-lg text-xs font-semibold text-white text-center truncate capitalize">
                                    Photo {i + 1}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Mobile Footer Action */}
            <div className="fixed bottom-0 left-0 right-0 p-3 bg-white border-t border-gray-200 flex gap-3 safe-bottom min-w-full">
                <button onClick={() => saveDraft()} disabled={readOnly || saving} className="flex-1 bg-slate-100 text-slate-700 py-4 rounded-lg text-xs font-semibold border border-gray-200 disabled:opacity-50">
                    Draft Save
                </button>
                <button onClick={submit} disabled={readOnly || saving} className="disabled:opacity-50 flex-[2] bg-blue-600 text-white py-4 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 capitalize">
                    <Save className="w-4 h-4" />
                    Submit Survey
                </button>
            </div>
        </div>
    );
}
