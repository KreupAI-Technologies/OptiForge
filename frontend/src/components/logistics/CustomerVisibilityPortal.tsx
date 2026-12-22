'use client';

import { dateTimeText, percentOf } from '@/lib/date-text';
import React, { useEffect, useState } from 'react';
import { Package, MapPin, Clock, CheckCircle, Eye } from 'lucide-react';
import { gpsTrackingService, type LogisticsShipment, type Trace } from '@/services/gps-tracking.service';
import { errorMessage } from './RecordDialogs';

interface Tracked {
  id: string;
  number: string;
  status: string;
  location: string;
  eta: string;
  progress: number;
}

const DONE = ['Delivered', 'Partially Delivered'];

function fromTrace(s: LogisticsShipment, t: Trace | null): Tracked {
  const travelled = t?.distanceTravelledKm ?? 0;
  const remaining = t?.distanceRemainingKm ?? null;
  const delivered = DONE.includes(s.status);
  const progress = delivered
    ? 100
    : remaining != null && travelled + remaining > 0
      ? percentOf(travelled, travelled + remaining)
      : ['Dispatched', 'In Transit', 'Out for Delivery'].includes(s.status) ? 10 : 0;
  const lastEvent = t?.events?.[(t.events ?? []).length - 1];
  return {
    id: s.id,
    number: s.trackingNumber || s.shipmentNumber,
    status: s.status,
    location: delivered
      ? s.destinationName ?? s.destinationCity ?? ''
      : lastEvent?.locationName ?? lastEvent?.city ?? (t?.lastPosition ? `${Number(t.lastPosition.latitude ?? 0).toFixed(3)}, ${Number(t.lastPosition.longitude ?? 0).toFixed(3)}` : s.originName ?? '—'),
    eta: delivered ? 'Delivered' : t?.plannedArrival ? dateTimeText(t.plannedArrival) : '—',
    progress,
  };
}

/** Shipment status by tracking number, from the live shipment trace. */
export default function CustomerVisibilityPortal() {
  const [query, setQuery] = useState('');
  const [all, setAll] = useState<LogisticsShipment[]>([]);
  const [shown, setShown] = useState<Tracked[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const rows = await gpsTrackingService.shipments();
        const list = Array.isArray(rows) ? rows : [];
        setAll(list);
        const recent = list.filter((s) => s.status !== 'Draft' && s.status !== 'Cancelled').slice(0, 5);
        setShown(await Promise.all(recent.map(async (s) => fromTrace(s, await gpsTrackingService.shipmentTrace(s.id).catch(() => null)))));
      } catch (e) {
        setError(errorMessage(e));
      }
    })();
  }, []);

  const track = async () => {
    const q = query.trim().toLowerCase();
    if (!q) return;
    const s = all.find((x) => [x.trackingNumber, x.shipmentNumber, x.referenceNumber].some((v) => v && v.toLowerCase() === q));
    if (!s) {
      setError(`No shipment with tracking number ${query.trim()}`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const t = await gpsTrackingService.shipmentTrace(s.id);
      const row = fromTrace(s, t);
      setShown((list) => [row, ...list.filter((x) => x.id !== row.id)]);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="w-full h-full bg-gradient-to-br from-gray-50 via-purple-50 to-pink-50 p-3">
      <div className="">
        <div className="mb-3">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Customer Visibility Portal</h1>
          <p className="text-gray-600">Self-service shipment tracking for customers</p>
        </div>

        <div className="bg-white rounded-xl shadow-lg border border-gray-200 p-3 mb-3">
          <div className="flex items-center gap-3 mb-3">
            <Eye className="w-8 h-8 text-purple-600" />
            <div>
              <h2 className="text-2xl font-bold text-gray-900">Track Your Shipment</h2>
              <p className="text-sm text-gray-600">Enter tracking or shipment number to view real-time status</p>
            </div>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && track()}
              placeholder="Enter tracking number"
              className="flex-1 px-4 py-3 border-2 border-gray-300 rounded-lg focus:border-purple-500 focus:outline-none"
            />
            <button onClick={track} disabled={busy} className="px-3 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 font-medium disabled:opacity-50">
              {busy ? 'Tracking…' : 'Track'}
            </button>
          </div>
          {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
        </div>

        <div className="bg-white rounded-xl shadow-lg border border-gray-200 p-3">
          <h2 className="text-2xl font-bold text-gray-900 mb-3">Shipments</h2>
          {shown.length === 0 && <p className="text-sm text-gray-500">No shipments to show.</p>}
          <div className="space-y-2">
            {shown.map((shipment) => (
              <div key={shipment.id} className="bg-gradient-to-br from-purple-50 to-pink-50 rounded-lg p-3 border border-purple-200">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-3">
                    <Package className="w-6 h-6 text-purple-600" />
                    <div>
                      <h3 className="font-semibold text-gray-900">Tracking #{shipment.number}</h3>
                      <p className="text-sm text-gray-600">{shipment.status}</p>
                    </div>
                  </div>
                  {shipment.progress === 100 ? (
                    <span className="px-3 py-1 rounded-full text-sm font-medium bg-green-100 text-green-800 flex items-center gap-1">
                      <CheckCircle className="w-4 h-4" />
                      {(shipment.status ?? '').toUpperCase()}
                    </span>
                  ) : (
                    <span className="px-3 py-1 rounded-full text-sm font-medium bg-blue-100 text-blue-800">
                      {(shipment.status ?? '').toUpperCase()}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 mb-2">
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <MapPin className="w-4 h-4" />
                    Current: {shipment.location}
                  </div>
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <Clock className="w-4 h-4" />
                    ETA: {shipment.eta}
                  </div>
                </div>

                <div className="mb-2">
                  <div className="flex justify-between text-sm mb-1">
                    <span className="text-gray-600">Delivery Progress</span>
                    <span className="font-semibold text-gray-900">{shipment.progress}%</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div className={`h-2 rounded-full ${shipment.progress === 100 ? 'bg-green-500' : 'bg-purple-500'}`} style={{ width: `${shipment.progress}%` }}></div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
