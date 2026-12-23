'use client';

import { cn } from '@/lib/utils';
import { Button, buttonVariants } from '@/components/ui/button';
import { use } from 'react';
import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowLeft, CheckCircle2, ClipboardSignature, Eye, MapPin, Phone, RefreshCw } from 'lucide-react';
import TraceView, { fmt } from '@/components/logistics/TraceView';
import { gpsTrackingService, LogisticsShipment, osmUrl, toNum, Trace } from '@/services/gps-tracking.service';

const MOVING = ['Dispatched', 'In Transit', 'Out for Delivery'];

export default function TrackingViewPage({ params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = use(paramsPromise);
  const router = useRouter();
  const [trace, setTrace] = useState<Trace | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setTrace(await gpsTrackingService.shipmentTrace(params.id));
    } catch (e: any) {
      setError(e?.response?.data?.message || e?.message || 'Could not load the shipment');
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!autoRefresh || !trace || !MOVING.includes(trace.status)) return;
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [autoRefresh, trace, load]);

  const s: LogisticsShipment | undefined = trace?.shipment;
  const delivered = trace?.status === 'Delivered';
  const exceptions = trace?.events.filter((e) => e.isException && !e.isResolved) ?? [];
  const podLat = toNum(s?.deliveryLatitude);
  const podLng = toNum(s?.deliveryLongitude);

  return (
    <div className="p-3">
      {error && <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => router.push('/logistics/tracking')} aria-label="Back">
            <ArrowLeft />
          </Button>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-semibold text-gray-900">Track Shipment</h1>
              {trace && <span className="rounded bg-blue-100 px-1.5 py-0.5 text-xs font-medium text-blue-700">{trace.status}</span>}
              {s?.priority && <span className="rounded bg-gray-100 px-1.5 py-0.5 text-xs text-gray-700">{s.priority}</span>}
            </div>
            <p className="mt-1 text-gray-600">
              {trace?.number ?? '...'}
              {s?.trackingNumber ? ` · Tracking ${s.trackingNumber}` : ''}
              {s?.transportCompanyName ? ` · ${s.transportCompanyName}` : ''}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm">
            <input type="checkbox" checked={autoRefresh} onChange={(e) => setAutoRefresh(e.target.checked)} /> Auto refresh
          </label>
          <Button variant="outline" onClick={load} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </Button>
          <Link href={`/logistics/tracking/trace?shipmentId=${params.id}`} className={buttonVariants({ variant: 'outline' })}>
            <MapPin /> Open in Full Screen
          </Link>
          {trace && MOVING.includes(trace.status) && (
            <Link href={`/logistics/tracking/pod?shipmentId=${params.id}`} className={buttonVariants()}>
              <ClipboardSignature /> Capture POD
            </Link>
          )}
          <Link href={`/logistics/shipping/view/${params.id}`} className={buttonVariants()}>
            <Eye /> Full Details
          </Link>
        </div>
      </div>

      {exceptions.length > 0 && (
        <Link href="/logistics/tracking/exceptions" className={cn(buttonVariants({ variant: 'outline' }), 'text-red-700 mb-3')}>
          <AlertTriangle /> {exceptions.length} open exception{exceptions.length > 1 ? 's' : ''}: {exceptions.map((e) => e.exceptionType).join(', ')}
        </Link>
      )}

      {s && (
        <div className="mb-2 grid grid-cols-1 gap-2 md:grid-cols-3">
          <div className="rounded-lg border border-gray-200 bg-white p-3 text-sm">
            <h3 className="mb-1 font-semibold text-gray-900">From</h3>
            <p>{s.originName || '-'}</p>
            <p className="text-gray-500">{[s.originCity, s.originState].filter(Boolean).join(', ')}</p>
            <p className="mt-1 text-xs text-gray-500">Picked up {fmt(s.actualPickupDate || s.dispatchedDate)}</p>
          </div>
          <div className="rounded-lg border border-gray-200 bg-white p-3 text-sm">
            <h3 className="mb-1 font-semibold text-gray-900">To</h3>
            <p>{s.destinationName || '-'}</p>
            <p className="text-gray-500">{s.destinationAddress}</p>
            <p className="text-gray-500">{[s.destinationCity, s.destinationState].filter(Boolean).join(', ')}</p>
            {s.destinationContactPerson && <p className="mt-1">{s.destinationContactPerson}</p>}
            {s.destinationContactPhone && (
              <a href={`tel:${s.destinationContactPhone}`} className="mt-1 flex items-center gap-1 text-blue-600">
                <Phone className="h-3 w-3" /> {s.destinationContactPhone}
              </a>
            )}
          </div>
          <div className="rounded-lg border border-gray-200 bg-white p-3 text-sm">
            <h3 className="mb-1 flex items-center gap-1 font-semibold text-gray-900"> Load</h3>
            <p>{s.totalPackages ?? 0} packages · {s.totalWeight ?? 0} {s.weightUnit ?? 'kg'}</p>
            <p className="text-gray-500">ETA {fmt(s.estimatedDeliveryDate || s.plannedDeliveryDate)}</p>
            {delivered && (
              <div className="mt-2 rounded bg-green-50 p-2 text-green-800">
                <p className="flex items-center gap-1 font-medium"><CheckCircle2 className="h-4 w-4" /> Delivered {fmt(s.actualDeliveryDate)}</p>
                <p>Received by {s.deliveredToName || '-'}{s.deliveredToDesignation ? ` (${s.deliveredToDesignation})` : ''}</p>
                {podLat != null && podLng != null && (
                  <a href={osmUrl(podLat, podLng)} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">
                    POD location
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {loading && !trace && <p className="text-sm text-gray-500">Loading...</p>}
      {trace && (
        <div className="rounded-lg border border-gray-200 bg-white p-3">
          <TraceView trace={trace} />
        </div>
      )}
    </div>
  );
}
