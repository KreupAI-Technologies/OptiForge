'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Loader2, Navigation, Phone, RefreshCw, Search } from 'lucide-react';
import TraceView from '@/components/logistics/TraceView';
import { gpsTrackingService, LogisticsShipment, Trace } from '@/services/gps-tracking.service';

const MOVING = ['Dispatched', 'In Transit', 'Out for Delivery'];

function TraceTracking() {
  const router = useRouter();
  const params = useSearchParams();
  const shipmentId = params.get('shipmentId');
  const tripId = params.get('tripId');

  const [query, setQuery] = useState('');
  const [shipments, setShipments] = useState<LogisticsShipment[]>([]);
  const [trace, setTrace] = useState<Trace | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    gpsTrackingService
      .shipments()
      .then(setShipments)
      .catch(() => setShipments([]));
  }, []);

  const load = useCallback(async () => {
    if (!shipmentId && !tripId) {
      setTrace(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setTrace(shipmentId ? await gpsTrackingService.shipmentTrace(shipmentId) : await gpsTrackingService.tripTrace(tripId!));
    } catch (e: any) {
      setTrace(null);
      setError(e?.response?.data?.message || e?.message || 'Could not load the trace');
    } finally {
      setLoading(false);
    }
  }, [shipmentId, tripId]);

  useEffect(() => {
    load();
  }, [load]);

  // Refresh a moving shipment or running trip every 30 seconds.
  useEffect(() => {
    if (!trace || trace.arrivedAt || !(MOVING.includes(trace.status) || ['In Progress', 'Delayed'].includes(trace.status))) return;
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [trace, load]);

  const track = () => {
    const q = query.trim().toLowerCase();
    if (!q) return;
    const hit = shipments.find((s) =>
      [s.shipmentNumber, s.trackingNumber, s.referenceNumber].some((v) => v && v.toLowerCase() === q),
    ) ?? shipments.find((s) => [s.shipmentNumber, s.trackingNumber].some((v) => v && v.toLowerCase().includes(q)));
    if (hit) router.push(`/logistics/tracking/trace?shipmentId=${hit.id}`);
    else setError(`No shipment matches "${query}"`);
  };

  const phone = trace?.shipment?.destinationContactPhone;

  return (
    <div className="flex h-[calc(100vh-64px)] flex-col overflow-hidden">
      <div className="flex flex-shrink-0 items-center justify-between border-b border-gray-200 bg-white px-3 py-2">
        <div className="flex items-center gap-2">
          <button onClick={() => router.back()} className="rounded-lg p-2 hover:bg-gray-100" aria-label="Back">
            <ArrowLeft className="h-5 w-5 text-gray-600" />
          </button>
          <div>
            <h1 className="flex items-center gap-2 text-xl font-bold text-gray-900">
              <Navigation className="h-6 w-6 text-orange-600" /> Trace &amp; Track Shipment
            </h1>
            <p className="text-xs text-gray-500">GPS trace, geofence arrival and tracking events</p>
          </div>
        </div>
        <button
          onClick={load}
          disabled={loading || (!shipmentId && !tripId)}
          className="flex items-center gap-2 rounded-lg p-2 text-gray-600 hover:bg-gray-100 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          <span className="text-xs font-bold">Refresh</span>
        </button>
      </div>

      <div className="flex flex-1 overflow-hidden">
        <div className="flex w-full flex-col overflow-hidden border-r border-gray-200 bg-white lg:w-[360px]">
          <div className="border-b border-gray-100 p-3">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && track()}
                  placeholder="Shipment or tracking number"
                  className="w-full rounded-lg border border-gray-200 py-2 pl-9 pr-3 font-mono text-sm"
                />
              </div>
              <button onClick={track} className="rounded-lg bg-orange-600 px-3 py-2 text-xs font-bold text-white hover:bg-orange-700">
                Track
              </button>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto">
            {shipments.length === 0 && <p className="p-4 text-sm text-gray-500">No shipments yet.</p>}
            {shipments.map((s) => (
              <Link
                key={s.id}
                href={`/logistics/tracking/trace?shipmentId=${s.id}`}
                className={`block border-b border-gray-100 px-3 py-2 text-sm hover:bg-orange-50 ${s.id === shipmentId ? 'bg-orange-50' : ''}`}
              >
                <div className="flex justify-between">
                  <span className="font-mono font-semibold text-gray-900">{s.shipmentNumber}</span>
                  <span className="text-xs text-gray-500">{s.status}</span>
                </div>
                <div className="truncate text-xs text-gray-500">
                  {s.originCity || s.originName || '-'} → {s.destinationCity || s.destinationName || '-'}
                </div>
              </Link>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto bg-gray-50 p-4">
          {error && <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>}
          {loading && !trace && (
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading trace...
            </div>
          )}
          {!shipmentId && !tripId && !error && (
            <p className="text-sm text-gray-500">Pick a shipment on the left, or search by number, to see its GPS trace.</p>
          )}
          {trace && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-mono text-lg font-bold text-gray-900">{trace.number}</h2>
                  <p className="text-sm text-gray-600">
                    {trace.status}
                    {trace.trip ? ` · Trip ${trace.trip.tripNumber}` : ''}
                  </p>
                </div>
                <div className="flex gap-2">
                  {phone && (
                    <a href={`tel:${phone}`} className="flex items-center gap-1 rounded-lg border border-green-200 bg-green-50 px-3 py-1.5 text-sm text-green-700">
                      <Phone className="h-4 w-4" /> Call receiver
                    </a>
                  )}
                  {trace.kind === 'shipment' && (
                    <Link href={`/logistics/tracking/view/${trace.id}`} className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm">
                      Shipment tracking
                    </Link>
                  )}
                </div>
              </div>
              <TraceView trace={trace} mapHeight={420} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function TraceTrackingPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-gray-500">Loading...</div>}>
      <TraceTracking />
    </Suspense>
  );
}
