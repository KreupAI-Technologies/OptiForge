'use client';

import { dateTimeText } from '@/lib/date-text';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, Gauge, MapPin, Navigation, Plus, RefreshCw, Search, Truck, X } from 'lucide-react';
import GeoMap, { GeoMarker } from '@/components/logistics/GeoMap';
import { currentPosition, FleetVehicle, gpsTrackingService, osmUrl } from '@/services/gps-tracking.service';
import { useToast } from '@/hooks/use-toast';
import apiClient from '@/lib/api-client';
import { RecordDialogHost, type DialogState } from '@/components/logistics/RecordDialogs';
import { VEHICLE_FIELDS } from '@/components/logistics/record-fields';

const fmt = (v?: string | null) => (v ? dateTimeText(v) : '-');

function stateOf(v: FleetVehicle): { label: string; color: string; cls: string } {
  if (v.silent) return { label: 'GPS silent', color: '#dc2626', cls: 'bg-red-100 text-red-700' };
  if (v.latitude == null) return { label: 'No GPS', color: '#9ca3af', cls: 'bg-gray-100 text-gray-600' };
  if (v.moving) return { label: 'Moving', color: '#16a34a', cls: 'bg-green-100 text-green-700' };
  if (v.trip) return { label: 'Stopped on trip', color: '#f59e0b', cls: 'bg-yellow-100 text-yellow-700' };
  return { label: 'Idle', color: '#2563eb', cls: 'bg-blue-100 text-blue-700' };
}

export default function FleetTrackingPage() {
  const { toast } = useToast();
  const [fleet, setFleet] = useState<FleetVehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'moving' | 'trip' | 'silent'>('all');
  const [selected, setSelected] = useState<string | null>(null);
  const [manual, setManual] = useState<{ vehicleId: string; latitude: string; longitude: string; speed: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [dialog, setDialog] = useState<DialogState>(null);

  const editVehicle = async (id: string) => {
    try {
      const { data } = await apiClient.get<Record<string, unknown>>(`/logistics/vehicles/${id}`);
      setDialog({ mode: 'edit', record: data });
    } catch (e: any) {
      toast({ title: 'Could not open the vehicle', description: e?.response?.data?.message || e?.message, variant: 'destructive' });
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setFleet(await gpsTrackingService.fleet());
    } catch (e: any) {
      setError(e?.response?.data?.message || e?.message || 'Could not load the fleet');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [load]);

  const shown = useMemo(
    () =>
      fleet.filter((v) => {
        const q = search.toLowerCase();
        const match =
          !q ||
          [v.registrationNumber, v.vehicleName, v.driverName, v.trip?.tripNumber, v.trip?.destinationName].some(
            (x) => x && x.toLowerCase().includes(q),
          );
        const f =
          filter === 'all' || (filter === 'moving' && v.moving) || (filter === 'trip' && !!v.trip) || (filter === 'silent' && v.silent);
        return match && f;
      }),
    [fleet, search, filter],
  );

  const markers: GeoMarker[] = shown
    .filter((v) => v.latitude != null && v.longitude != null)
    .map((v) => ({
      id: v.vehicleId,
      kind: 'vehicle',
      latitude: v.latitude!,
      longitude: v.longitude!,
      label: v.registrationNumber,
      color: v.vehicleId === selected ? '#7c3aed' : stateOf(v).color,
      title: `${v.registrationNumber} · ${stateOf(v).label} · last fix ${fmt(v.recordedAt)}`,
      onSelect: () => setSelected(v.vehicleId),
    }));
  const sel = fleet.find((v) => v.vehicleId === selected) ?? null;

  const stats = {
    total: fleet.length,
    moving: fleet.filter((v) => v.moving).length,
    onTrip: fleet.filter((v) => v.trip).length,
    silent: fleet.filter((v) => v.silent).length,
  };

  const openManual = async (v: FleetVehicle) => {
    const here = await currentPosition();
    setManual({
      vehicleId: v.vehicleId,
      latitude: String(here?.latitude ?? v.latitude ?? ''),
      longitude: String(here?.longitude ?? v.longitude ?? ''),
      speed: '',
    });
  };

  const saveManual = async () => {
    if (!manual) return;
    const latitude = Number(manual.latitude);
    const longitude = Number(manual.longitude);
    if (!manual.latitude || !manual.longitude || Number.isNaN(latitude) || Number.isNaN(longitude)) {
      toast({ title: 'Enter a latitude and longitude', variant: 'destructive' });
      return;
    }
    setSaving(true);
    try {
      const r = await gpsTrackingService.sendPositions({
        vehicleId: manual.vehicleId,
        source: 'manual',
        points: [{ latitude, longitude, speed: manual.speed ? Number(manual.speed) : undefined, recordedAt: new Date().toISOString() }],
      });
      if ((r.rejected ?? []).length) {
        toast({ title: 'Position rejected', description: r.rejected[0].reason, variant: 'destructive' });
      } else {
        toast({
          title: 'Position recorded',
          description: (r.arrivals ?? []).length ? `Arrived: ${(r.arrivals ?? []).join(', ')}` : undefined,
        });
        setManual(null);
        await load();
      }
    } catch (e: any) {
      toast({ title: 'Could not record the position', description: e?.response?.data?.message || e?.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900">
            <Truck className="h-8 w-8 text-blue-600" /> Fleet Tracking
          </h1>
          <p className="mt-1 text-gray-600">Latest GPS position of every vehicle, refreshed every 30 seconds</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={load}
            disabled={loading}
            className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button onClick={() => setDialog({ mode: 'create' })} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700">
            <Plus className="h-4 w-4" /> Add Vehicle
          </button>
        </div>
      </div>

      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: 'Vehicles', value: stats.total, icon: <Truck className="h-5 w-5 text-blue-600" />, f: 'all' as const },
          { label: 'Moving', value: stats.moving, icon: <Gauge className="h-5 w-5 text-green-600" />, f: 'moving' as const },
          { label: 'On a trip', value: stats.onTrip, icon: <Navigation className="h-5 w-5 text-yellow-600" />, f: 'trip' as const },
          { label: 'GPS silent', value: stats.silent, icon: <AlertTriangle className="h-5 w-5 text-red-600" />, f: 'silent' as const },
        ].map((c) => (
          <button
            key={c.label}
            onClick={() => setFilter(c.f)}
            className={`rounded-lg border p-3 text-left ${filter === c.f ? 'border-blue-400 bg-blue-50' : 'border-gray-200 bg-white'}`}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600">{c.label}</span>
              {c.icon}
            </div>
            <div className="mt-1 text-2xl font-bold text-gray-900">{c.value}</div>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <GeoMap
            markers={markers}
            height={460}
            emptyText={loading ? 'Loading...' : 'No vehicle has reported a GPS position yet'}
            geofence={
              sel?.trip?.destinationLatitude != null && sel.trip.destinationLongitude != null
                ? { latitude: sel.trip.destinationLatitude, longitude: sel.trip.destinationLongitude, radiusMeters: 300 }
                : undefined
            }
          />
        </div>
        <div className="rounded-lg border border-gray-200 bg-white p-4">
          {!sel ? (
            <p className="text-sm text-gray-500">Click a vehicle on the map or in the list to see its trip.</p>
          ) : (
            <div className="space-y-2 text-sm">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="text-lg font-bold text-gray-900">{sel.registrationNumber}</h2>
                  <p className="text-gray-500">{sel.vehicleName} · {sel.vehicleType}</p>
                </div>
                <button onClick={() => setSelected(null)} aria-label="Close" className="rounded p-1 hover:bg-gray-100">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${stateOf(sel).cls}`}>{stateOf(sel).label}</span>
              <p>Driver: {sel.driverName || '-'}</p>
              <p>Speed: {sel.speed != null ? `${Math.round(sel.speed)} km/h` : '-'}</p>
              <p>
                Last fix: {fmt(sel.recordedAt)}
                {sel.minutesSinceFix != null ? ` (${sel.minutesSinceFix} min ago)` : ''}
              </p>
              {sel.latitude != null && sel.longitude != null && (
                <a className="flex items-center gap-1 text-blue-600 hover:underline" href={osmUrl(sel.latitude, sel.longitude)} target="_blank" rel="noopener noreferrer">
                  <MapPin className="h-4 w-4" /> {Number(sel.latitude ?? 0).toFixed(5)}, {Number(sel.longitude ?? 0).toFixed(5)}
                </a>
              )}
              {sel.trip ? (
                <div className="mt-2 rounded-lg bg-gray-50 p-3">
                  <p className="font-semibold">Trip {sel.trip.tripNumber} · {sel.trip.status}</p>
                  <p>To {sel.trip.destinationName}</p>
                  <p>Planned arrival {fmt(sel.trip.plannedEndTime)}</p>
                  {sel.trip.completionPercentage != null && <p>{sel.trip.completionPercentage}% of the way</p>}
                  {sel.trip.arrivedAt && <p className="text-green-700">Arrived {fmt(sel.trip.arrivedAt)}</p>}
                  <Link href={`/logistics/tracking/trace?tripId=${sel.trip.id}`} className="mt-2 inline-block text-blue-600 hover:underline">
                    Open trip trace
                  </Link>
                </div>
              ) : (
                <p className="text-gray-500">Not on a trip.</p>
              )}
              <button onClick={() => openManual(sel)} className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2 hover:bg-gray-50">
                Record position manually
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="rounded-lg border border-gray-200 bg-white">
        <div className="flex items-center gap-2 border-b border-gray-200 p-3">
          <Search className="h-4 w-4 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search vehicle, driver, trip or destination"
            className="flex-1 text-sm outline-none"
          />
        </div>
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
            <tr>
              <th className="px-3 py-2">Vehicle</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Driver</th>
              <th className="px-3 py-2">Trip</th>
              <th className="px-3 py-2">Last fix</th>
              <th className="px-3 py-2">Speed</th>
              <th className="px-3 py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-gray-500">{loading ? 'Loading...' : 'No vehicles'}</td>
              </tr>
            )}
            {shown.map((v) => (
              <tr key={v.vehicleId} className={`border-t border-gray-100 ${v.vehicleId === selected ? 'bg-purple-50' : ''}`}>
                <td className="px-3 py-2 font-medium">{v.registrationNumber}<div className="text-xs text-gray-500">{v.vehicleName}</div></td>
                <td className="px-3 py-2"><span className={`rounded-full px-2 py-0.5 text-xs ${stateOf(v).cls}`}>{stateOf(v).label}</span></td>
                <td className="px-3 py-2">{v.driverName || '-'}</td>
                <td className="px-3 py-2">{v.trip ? `${v.trip.tripNumber} → ${v.trip.destinationName}` : '-'}</td>
                <td className="px-3 py-2">{v.minutesSinceFix != null ? `${v.minutesSinceFix} min ago` : 'never'}</td>
                <td className="px-3 py-2">{v.speed != null ? `${Math.round(v.speed)} km/h` : '-'}</td>
                <td className="px-3 py-2">
                  <div className="flex gap-2">
                    <button onClick={() => setSelected(v.vehicleId)} className="text-blue-600 hover:underline">View</button>
                    <button onClick={() => editVehicle(v.vehicleId)} className="text-gray-600 hover:underline">Edit</button>
                    <button onClick={() => openManual(v)} className="text-gray-600 hover:underline">Position</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <RecordDialogHost state={dialog} setState={setDialog} onSaved={() => load()} resource="vehicles" noun="Vehicle" fields={VEHICLE_FIELDS} />

      {manual && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm space-y-3 rounded-lg bg-white p-5">
            <h3 className="text-lg font-semibold">Record position</h3>
            <p className="text-xs text-gray-500">
              For vehicles without a GPS device. Prefilled with this browser&apos;s location when allowed.
            </p>
            {(['latitude', 'longitude', 'speed'] as const).map((k) => (
              <label key={k} className="block text-sm">
                <span className="capitalize text-gray-700">{k === 'speed' ? 'Speed (km/h, optional)' : k}</span>
                <input
                  value={manual[k]}
                  onChange={(e) => setManual({ ...manual, [k]: e.target.value })}
                  inputMode="decimal"
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                />
              </label>
            ))}
            <div className="flex justify-end gap-2">
              <button onClick={() => setManual(null)} className="rounded-lg border border-gray-300 px-4 py-2 text-sm">Cancel</button>
              <button onClick={saveManual} disabled={saving} className="rounded-lg bg-blue-600 px-4 py-2 text-sm text-white disabled:opacity-50">
                {saving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
