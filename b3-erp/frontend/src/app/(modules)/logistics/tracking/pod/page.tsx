'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Camera, CheckCircle, Clock, Crosshair, Download, Eraser, Eye, FileText, MapPin, Search, X } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { currentPosition, gpsTrackingService, LogisticsShipment, osmUrl, toNum } from '@/services/gps-tracking.service';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';
const fileUrl = (u?: string | null) => (u ? (u.startsWith('http') ? u : `${API}${u}`) : '');
const fmt = (v?: string | null) => (v ? new Date(v).toLocaleString() : '-');

/** Finger / mouse signature pad. */
function SignaturePad({ onChange }: { onChange: (dirty: boolean) => void }, ref: React.Ref<HTMLCanvasElement>) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);
  React.useImperativeHandle(ref, () => canvas.current as HTMLCanvasElement);
  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * e.currentTarget.width, ((e.clientY - r.top) / r.height) * e.currentTarget.height];
  };
  return (
    <canvas
      ref={canvas}
      width={600}
      height={180}
      className="h-36 w-full touch-none rounded-lg border border-gray-300 bg-white"
      onPointerDown={(e) => {
        const ctx = e.currentTarget.getContext('2d')!;
        const [x, y] = pos(e);
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#111827';
        ctx.beginPath();
        ctx.moveTo(x, y);
        drawing.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!drawing.current) return;
        const ctx = e.currentTarget.getContext('2d')!;
        const [x, y] = pos(e);
        ctx.lineTo(x, y);
        ctx.stroke();
        onChange(true);
      }}
      onPointerUp={() => {
        drawing.current = false;
      }}
    />
  );
}
const SignatureCanvas = React.forwardRef(SignaturePad);

interface Capture {
  shipment: LogisticsShipment;
  receivedByName: string;
  receivedByDesignation: string;
  remarks: string;
  photos: File[];
  latitude: number | null;
  longitude: number | null;
  signed: boolean;
}

function ProofOfDeliveryPageInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { toast } = useToast();
  const [pending, setPending] = useState<LogisticsShipment[]>([]);
  const [delivered, setDelivered] = useState<LogisticsShipment[]>([]);
  const [tab, setTab] = useState<'pending' | 'delivered'>('pending');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [capture, setCapture] = useState<Capture | null>(null);
  const [saving, setSaving] = useState(false);
  const [detail, setDetail] = useState<LogisticsShipment | null>(null);
  const sig = useRef<HTMLCanvasElement | null>(null);

  const startCapture = useCallback(async (s: LogisticsShipment) => {
    setCapture({ shipment: s, receivedByName: s.destinationContactPerson || '', receivedByDesignation: '', remarks: '', photos: [], latitude: null, longitude: null, signed: false });
    const here = await currentPosition();
    if (here) setCapture((c) => (c && c.shipment.id === s.id ? { ...c, latitude: here.latitude, longitude: here.longitude } : c));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const q = await gpsTrackingService.podQueue();
      setPending(q.pending);
      setDelivered(q.delivered);
      return q;
    } catch (e: any) {
      setError(e?.response?.data?.message || e?.message || 'Failed to load deliveries');
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load().then((q) => {
      const id = params.get('shipmentId');
      const s = id && q?.pending.find((x) => x.id === id);
      if (s) startCapture(s);
      const d = id && q?.delivered.find((x) => x.id === id);
      if (d) {
        setTab('delivered');
        setDetail(d);
      }
    });
  }, [load, params, startCapture]);

  const list = useMemo(() => {
    const src = tab === 'pending' ? pending : delivered;
    const q = search.toLowerCase();
    return src.filter((s) => !q || [s.shipmentNumber, s.trackingNumber, s.destinationName, s.deliveredToName].some((v) => v && v.toLowerCase().includes(q)));
  }, [tab, pending, delivered, search]);

  const clearSignature = () => {
    const c = sig.current;
    c?.getContext('2d')?.clearRect(0, 0, c.width, c.height);
    setCapture((x) => (x ? { ...x, signed: false } : x));
  };

  const submit = async () => {
    if (!capture) return;
    const s = capture.shipment;
    if (!capture.receivedByName.trim()) return toast({ title: 'Enter who received the goods', variant: 'destructive' });
    if (s.requiresSignature && !capture.signed) return toast({ title: 'This shipment needs the recipient\'s signature', variant: 'destructive' });
    setSaving(true);
    try {
      let signatureAttachmentId: string | undefined;
      if (capture.signed && sig.current) {
        const blob = await new Promise<Blob | null>((r) => sig.current!.toBlob(r, 'image/png'));
        if (blob) {
          const file = new File([blob], `signature-${s.shipmentNumber}.png`, { type: 'image/png' });
          signatureAttachmentId = (await gpsTrackingService.uploadPodFile(s.id, file)).id;
        }
      }
      const photoAttachmentIds: string[] = [];
      for (const p of capture.photos) photoAttachmentIds.push((await gpsTrackingService.uploadPodFile(s.id, p)).id);
      await gpsTrackingService.recordPod(s.id, {
        receivedByName: capture.receivedByName.trim(),
        receivedByDesignation: capture.receivedByDesignation.trim() || undefined,
        signatureAttachmentId,
        photoAttachmentIds,
        latitude: capture.latitude ?? undefined,
        longitude: capture.longitude ?? undefined,
        remarks: capture.remarks.trim() || undefined,
      });
      toast({ title: 'Proof of delivery recorded', description: `${s.shipmentNumber} is delivered` });
      setCapture(null);
      await load();
      setTab('delivered');
    } catch (e: any) {
      toast({ title: 'Could not record the delivery', description: e?.response?.data?.message || e?.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const downloadPod = (s: LogisticsShipment) => {
    const lat = toNum(s.deliveryLatitude);
    const lng = toNum(s.deliveryLongitude);
    const lines = [
      `Proof of delivery - ${s.shipmentNumber}`,
      `Delivered: ${fmt(s.actualDeliveryDate)}`,
      `To: ${s.destinationName ?? ''} ${s.destinationAddress ?? ''}`,
      `Received by: ${s.deliveredToName ?? ''}${s.deliveredToDesignation ? ` (${s.deliveredToDesignation})` : ''}`,
      `Location: ${lat != null && lng != null ? `${lat}, ${lng} ${osmUrl(lat, lng)}` : 'not captured'}`,
      `Remarks: ${s.deliveryRemarks ?? ''}`,
      `Signature: ${s.deliverySignatureUrl ? fileUrl(s.deliverySignatureUrl) : 'none'}`,
      ...(s.deliveryPhotos ?? []).map((p, i) => `Photo ${i + 1}: ${fileUrl(p.url)}`),
    ];
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `POD-${s.shipmentNumber}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3 p-6 text-sm">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button onClick={() => router.back()} className="rounded-lg p-2 hover:bg-gray-100" aria-label="Back"><ArrowLeft className="h-5 w-5" /></button>
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900"><FileText className="h-7 w-7 text-green-600" /> Proof of Delivery</h1>
            <p className="text-gray-500">Capture the recipient, signature, photos and location at handover</p>
          </div>
        </div>
      </div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-red-700">{error}</div>}

      <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => setTab('pending')} className={`flex items-center gap-1 rounded-lg px-4 py-2 ${tab === 'pending' ? 'bg-orange-600 text-white' : 'border bg-white'}`}>
          <Clock className="h-4 w-4" /> Awaiting POD ({pending.length})
        </button>
        <button onClick={() => setTab('delivered')} className={`flex items-center gap-1 rounded-lg px-4 py-2 ${tab === 'delivered' ? 'bg-green-600 text-white' : 'border bg-white'}`}>
          <CheckCircle className="h-4 w-4" /> Delivered ({delivered.length})
        </button>
        <div className="relative ml-auto min-w-[240px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search" className="w-full rounded-lg border py-2 pl-9 pr-3" />
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border bg-white">
        <table className="w-full">
          <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
            <tr>
              <th className="px-3 py-2">Shipment</th>
              <th className="px-3 py-2">Destination</th>
              <th className="px-3 py-2">{tab === 'pending' ? 'Status' : 'Received by'}</th>
              <th className="px-3 py-2">{tab === 'pending' ? 'ETA' : 'Delivered'}</th>
              <th className="px-3 py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 && <tr><td colSpan={5} className="px-3 py-8 text-center text-gray-500">{loading ? 'Loading...' : 'Nothing here'}</td></tr>}
            {list.map((s) => (
              <tr key={s.id} className="border-t">
                <td className="px-3 py-2 font-mono font-semibold">{s.shipmentNumber}</td>
                <td className="px-3 py-2">{s.destinationName || '-'}<div className="text-xs text-gray-500">{s.destinationCity}</div></td>
                <td className="px-3 py-2">{tab === 'pending' ? <>{s.status}{s.arrivedAt && <div className="text-xs text-green-700">At destination {fmt(s.arrivedAt)}</div>}</> : s.deliveredToName || '-'}</td>
                <td className="px-3 py-2 text-xs">{tab === 'pending' ? fmt(s.estimatedDeliveryDate || s.plannedDeliveryDate) : fmt(s.actualDeliveryDate)}</td>
                <td className="px-3 py-2">
                  {tab === 'pending' ? (
                    <button onClick={() => startCapture(s)} className="rounded-lg bg-green-600 px-3 py-1.5 text-white hover:bg-green-700">Capture POD</button>
                  ) : (
                    <div className="flex gap-3">
                      <button onClick={() => setDetail(s)} className="flex items-center gap-1 text-blue-600 hover:underline"><Eye className="h-4 w-4" /> View Details</button>
                      <button onClick={() => downloadPod(s)} className="flex items-center gap-1 text-gray-600 hover:underline"><Download className="h-4 w-4" /> Download</button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {capture && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 p-4">
          <div className="w-full max-w-lg space-y-3 rounded-lg bg-white p-5">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-semibold">Proof of delivery · {capture.shipment.shipmentNumber}</h3>
                <p className="text-gray-500">{capture.shipment.destinationName} {capture.shipment.destinationAddress}</p>
              </div>
              <button onClick={() => setCapture(null)} aria-label="Close" className="rounded p-1 hover:bg-gray-100"><X className="h-4 w-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-gray-700">Received by *</span>
                <input value={capture.receivedByName} onChange={(e) => setCapture({ ...capture, receivedByName: e.target.value })} className="mt-1 w-full rounded-lg border px-3 py-2" />
              </label>
              <label className="block">
                <span className="text-gray-700">Designation</span>
                <input value={capture.receivedByDesignation} onChange={(e) => setCapture({ ...capture, receivedByDesignation: e.target.value })} className="mt-1 w-full rounded-lg border px-3 py-2" />
              </label>
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="text-gray-700">Signature{capture.shipment.requiresSignature ? ' *' : ''}</span>
                <button onClick={clearSignature} className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-800"><Eraser className="h-3 w-3" /> Clear</button>
              </div>
              <SignatureCanvas ref={sig} onChange={(d) => !capture.signed && d && setCapture((c) => (c ? { ...c, signed: true } : c))} />
            </div>
            <label className="block">
              <span className="flex items-center gap-1 text-gray-700"><Camera className="h-4 w-4" /> Photos</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                multiple
                onChange={(e) => setCapture({ ...capture, photos: Array.from(e.target.files ?? []) })}
                className="mt-1 block w-full text-xs"
              />
              {capture.photos.length > 0 && <span className="text-xs text-gray-500">{capture.photos.length} photo(s)</span>}
            </label>
            <div className="flex items-center justify-between rounded-lg bg-gray-50 p-2">
              <span className="flex items-center gap-1">
                <MapPin className="h-4 w-4" />
                {capture.latitude != null && capture.longitude != null ? (
                  <a href={osmUrl(capture.latitude, capture.longitude)} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">
                    {capture.latitude.toFixed(5)}, {capture.longitude.toFixed(5)}
                  </a>
                ) : (
                  'Location not captured'
                )}
              </span>
              <button
                onClick={async () => {
                  const p = await currentPosition();
                  if (p) setCapture((c) => (c ? { ...c, latitude: p.latitude, longitude: p.longitude } : c));
                  else toast({ title: 'Location unavailable', description: 'Allow location access in the browser', variant: 'destructive' });
                }}
                className="flex items-center gap-1 rounded border bg-white px-2 py-1 text-xs"
              >
                <Crosshair className="h-3 w-3" /> Capture location
              </button>
            </div>
            <label className="block">
              <span className="text-gray-700">Remarks</span>
              <textarea value={capture.remarks} onChange={(e) => setCapture({ ...capture, remarks: e.target.value })} rows={2} className="mt-1 w-full rounded-lg border px-3 py-2" />
            </label>
            <div className="flex justify-end gap-2">
              <button onClick={() => setCapture(null)} className="rounded-lg border px-4 py-2">Cancel</button>
              <button onClick={submit} disabled={saving} className="rounded-lg bg-green-600 px-4 py-2 text-white disabled:opacity-50">{saving ? 'Saving...' : 'Confirm delivery'}</button>
            </div>
          </div>
        </div>
      )}

      {detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 p-4">
          <div className="w-full max-w-lg space-y-2 rounded-lg bg-white p-5">
            <div className="flex items-start justify-between">
              <h3 className="text-lg font-semibold">POD · {detail.shipmentNumber}</h3>
              <button onClick={() => setDetail(null)} aria-label="Close" className="rounded p-1 hover:bg-gray-100"><X className="h-4 w-4" /></button>
            </div>
            <p>Delivered {fmt(detail.actualDeliveryDate)} to {detail.destinationName}</p>
            <p>Received by <b>{detail.deliveredToName || '-'}</b>{detail.deliveredToDesignation ? ` (${detail.deliveredToDesignation})` : ''}</p>
            {toNum(detail.deliveryLatitude) != null && toNum(detail.deliveryLongitude) != null && (
              <a href={osmUrl(toNum(detail.deliveryLatitude)!, toNum(detail.deliveryLongitude)!)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-blue-600 hover:underline">
                <MapPin className="h-4 w-4" /> Captured at {toNum(detail.deliveryLatitude)!.toFixed(5)}, {toNum(detail.deliveryLongitude)!.toFixed(5)}
              </a>
            )}
            {detail.deliveryRemarks && <p className="text-gray-600">{detail.deliveryRemarks}</p>}
            {detail.deliverySignatureUrl ? (
              <div>
                <p className="text-gray-700">Signature</p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={fileUrl(detail.deliverySignatureUrl)} alt="Signature" className="mt-1 max-h-32 rounded border" />
              </div>
            ) : (
              <p className="text-gray-500">No signature captured.</p>
            )}
            {(detail.deliveryPhotos ?? []).length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {detail.deliveryPhotos!.map((p) => (
                  <a key={p.url} href={fileUrl(p.url)} target="_blank" rel="noopener noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={fileUrl(p.url)} alt={p.description} className="h-24 w-full rounded border object-cover" />
                  </a>
                ))}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Link href={`/logistics/tracking/view/${detail.id}`} className="rounded-lg border px-4 py-2">Tracking</Link>
              <button onClick={() => downloadPod(detail)} className="rounded-lg bg-blue-600 px-4 py-2 text-white">Download</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ProofOfDeliveryPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-gray-500">Loading...</div>}>
      <ProofOfDeliveryPageInner />
    </Suspense>
  );
}
