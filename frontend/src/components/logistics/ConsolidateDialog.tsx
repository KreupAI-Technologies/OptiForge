'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Shell } from '@/components/sales/DialogShell';
import { LogisticsService } from '@/services/logistics.service';
import { driverOptions, vehicleOptions } from './record-fields';
import { errorMessage } from './RecordDialogs';

interface PendingOrder {
  id: string;
  orderNumber: string;
  customerName: string | null;
  deliveryAddress?: { city?: string | null } | null;
  totalWeight: number;
  priority: string;
  estimatedDistance: number | null;
}

/**
 * Puts pending outbound shipments on one multi-drop trip
 * (POST /logistics/consolidation/consolidate). Opened empty from "Create
 * Consolidation", or with a suggested group's shipments ticked.
 */
export function ConsolidateDialog({
  preselected = [],
  vehicleId: suggestedVehicle,
  onDone,
  onClose,
}: {
  preselected?: string[];
  vehicleId?: string;
  onDone: (trip: { tripNumber: string; totalOrders: number }) => void;
  onClose: () => void;
}) {
  const [orders, setOrders] = useState<PendingOrder[]>([]);
  const [vehicles, setVehicles] = useState<Array<{ value: string; label: string }>>([]);
  const [drivers, setDrivers] = useState<Array<{ value: string; label: string }>>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set(preselected));
  const [vehicleId, setVehicleId] = useState(suggestedVehicle ?? '');
  const [driverId, setDriverId] = useState('');
  const [start, setStart] = useState('');
  const [distance, setDistance] = useState('');
  const [duration, setDuration] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    LogisticsService.getConsolidationPendingOrders()
      .then((rows) => setOrders(Array.isArray(rows) ? rows : []))
      .catch((e) => setError(errorMessage(e)));
    vehicleOptions().then(setVehicles).catch(() => undefined);
    driverOptions().then(setDrivers).catch(() => undefined);
  }, []);

  const chosen = useMemo(() => orders.filter((o) => picked.has(o.id)), [orders, picked]);
  const weight = chosen.reduce((s, o) => s + Number(o.totalWeight || 0), 0);
  const needsDistance = chosen.some((o) => o.estimatedDistance == null);

  const toggle = (id: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const submit = async () => {
    if (chosen.length < 2) return setError('Pick at least two shipments to consolidate');
    if (!vehicleId || !driverId || !start) return setError('Vehicle, driver and planned start are required');
    setBusy(true);
    setError(null);
    try {
      const trip = await LogisticsService.consolidate({
        shipmentIds: chosen.map((o) => o.id),
        vehicleId,
        driverId,
        plannedStartTime: new Date(start).toISOString(),
        ...(distance ? { plannedDistance: Number(distance) } : {}),
        ...(duration ? { estimatedDurationMinutes: Number(duration) } : {}),
        ...(notes ? { notes } : {}),
      });
      onDone(trip);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell
      title="Create consolidation"
      subtitle="Puts the ticked shipments on one multi-drop trip."
      onClose={onClose}
      onSubmit={submit}
      submitLabel="Consolidate"
      busy={busy}
      error={error}
      wide
    >
      <div className="border rounded-lg max-h-64 overflow-y-auto">
        {orders.length === 0 && <p className="p-3 text-sm text-gray-500">No pending outbound shipments.</p>}
        {orders.map((o) => (
          <label key={o.id} className="flex items-center gap-3 px-3 py-2 border-b last:border-b-0 text-sm cursor-pointer hover:bg-gray-50">
            <input type="checkbox" checked={picked.has(o.id)} onChange={() => toggle(o.id)} className="h-4 w-4" />
            <span className="font-medium w-36">{o.orderNumber}</span>
            <span className="flex-1 text-gray-600">
              {o.customerName ?? '—'} · {o.deliveryAddress?.city ?? '—'}
            </span>
            <span className="text-gray-500">{Number(o.totalWeight || 0).toLocaleString()} kg</span>
            <span className="text-xs text-gray-400 w-14 text-right capitalize">{o.priority}</span>
          </label>
        ))}
      </div>
      <p className="text-xs text-gray-500">
        {chosen.length} shipment(s), {weight.toLocaleString()} kg
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
        <label>
          <span className="block text-gray-700 mb-1">Vehicle *</span>
          <select value={vehicleId} onChange={(e) => setVehicleId(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
            <option value="">Select…</option>
            {vehicles.map((v) => (
              <option key={v.value} value={v.value}>{v.label}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="block text-gray-700 mb-1">Driver *</span>
          <select value={driverId} onChange={(e) => setDriverId(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
            <option value="">Select…</option>
            {drivers.map((d) => (
              <option key={d.value} value={d.value}>{d.label}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="block text-gray-700 mb-1">Planned start *</span>
          <input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
        </label>
        <label>
          <span className="block text-gray-700 mb-1">Planned distance (km){needsDistance ? ' *' : ''}</span>
          <input type="number" min={0} value={distance} onChange={(e) => setDistance(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
        </label>
        <label>
          <span className="block text-gray-700 mb-1">Estimated duration (min){needsDistance ? ' *' : ''}</span>
          <input type="number" min={0} value={duration} onChange={(e) => setDuration(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
        </label>
        <label>
          <span className="block text-gray-700 mb-1">Notes</span>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
        </label>
      </div>
    </Shell>
  );
}
