'use client';

import { dateText } from '@/lib/date-text';
import React, { useCallback, useEffect, useState } from 'react';
import { Navigation, TrendingDown, MapPin, RefreshCw } from 'lucide-react';
import { LogisticsService } from '@/services/logistics.service';
import { errorMessage } from './RecordDialogs';

interface RouteRow {
  id: string;
  routeCode: string;
  routeName: string;
  originName?: string;
  destinationName?: string;
  totalDistance?: number | string | null;
  estimatedDurationMinutes?: number | null;
  numberOfStops?: number | null;
  isOptimized?: boolean;
  lastOptimizedAt?: string | null;
  stops?: Array<{ stopNumber: number; stopName: string; address?: string }>;
}

interface Result {
  reordered: boolean;
  beforeKm: number | null;
  afterKm: number | null;
  savedKm: number | null;
}

/** Active routes; optimising one re-sequences its stops on the server. */
export default function RouteOptimization() {
  const [routes, setRoutes] = useState<RouteRow[]>([]);
  const [results, setResults] = useState<Record<string, Result>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const rows = await LogisticsService.getRoutes({ status: 'Active' });
      setRoutes(Array.isArray(rows) ? rows : []);
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const optimize = async (r: RouteRow) => {
    setBusy(r.id);
    try {
      const out = await LogisticsService.recordAction<RouteRow & { optimization: Result }>('routes', r.id, 'optimize', {});
      setResults((m) => ({ ...m, [r.id]: out.optimization }));
      setRoutes((list) => list.map((x) => (x.id === r.id ? { ...x, ...out } : x)));
      setOpen(r.id);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const optimized = routes.filter((r) => r.isOptimized).length;
  const saved = Object.values(results).reduce((s, r) => s + (r.savedKm ?? 0), 0);
  const stops = routes.reduce((s, r) => s + (r.stops?.length ?? Number(r.numberOfStops ?? 0)), 0);

  return (
    <div className="w-full h-full bg-gradient-to-br from-gray-50 via-green-50 to-emerald-50 p-3">
      <div className="">
        <div className="mb-3 flex justify-between items-start">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 mb-2">Route Optimization & Planning</h1>
            <p className="text-gray-600">Re-sequence route stops by nearest neighbour to cut distance</p>
          </div>
          <button onClick={load} className="px-3 py-2 bg-white border rounded-lg text-sm flex items-center gap-1 hover:bg-gray-50">
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
        </div>
        {error && <div className="mb-3 bg-red-50 border border-red-200 text-red-700 px-4 py-2 rounded-lg text-sm">{error}</div>}

        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-3">
          {[
            { label: 'Active Routes', value: String(routes.length), color: 'text-blue-600' },
            { label: 'Optimized', value: String(optimized), color: 'text-green-600' },
            { label: 'Stops Planned', value: String(stops), color: 'text-purple-600' },
            { label: 'Distance Saved (this session)', value: `${saved.toFixed(1)} km`, color: 'text-orange-600' },
          ].map((stat) => (
            <div key={stat.label} className="bg-white rounded-xl shadow-lg p-3 border border-gray-200">
              <p className="text-sm text-gray-600 mb-1">{stat.label}</p>
              <p className={`text-3xl font-bold ${stat.color}`}>{stat.value}</p>
            </div>
          ))}
        </div>

        <div className="bg-white rounded-xl shadow-lg border border-gray-200 p-3">
          <h2 className="text-2xl font-bold text-gray-900 mb-3">Routes</h2>
          {routes.length === 0 && <p className="text-sm text-gray-500">No active routes. Add routes in the route master.</p>}
          <div className="space-y-3">
            {routes.map((route) => {
              const res = results[route.id];
              return (
                <div key={route.id} className="bg-gradient-to-br from-green-50 to-emerald-50 rounded-lg p-3 border border-green-200">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-3">
                      <Navigation className="w-6 h-6 text-green-600" />
                      <div>
                        <h3 className="font-semibold text-gray-900">
                          {route.routeCode} · {route.originName ?? route.routeName} → {route.destinationName ?? ''}
                        </h3>
                        <p className="text-sm text-gray-600">
                          {route.stops?.length ?? route.numberOfStops ?? 0} stops · {Number(route.totalDistance ?? 0)} km
                          {route.lastOptimizedAt ? ` · optimised ${dateText(route.lastOptimizedAt)}` : ''}
                        </p>
                      </div>
                    </div>
                    {res && (
                      <span className="px-3 py-1 rounded-full text-sm font-medium bg-green-100 text-green-800 flex items-center gap-1">
                        <TrendingDown className="w-4 h-4" />
                        {res.reordered
                          ? res.savedKm != null ? `${res.savedKm} km saved` : 'Stops re-sequenced'
                          : 'Already optimal'}
                      </span>
                    )}
                  </div>

                  {res && res.beforeKm != null && (
                    <p className="text-sm text-gray-700 mb-2">
                      Straight-line path: {res.beforeKm} km → {res.afterKm} km
                    </p>
                  )}

                  {open === route.id && (
                    <ol className="mb-2 text-sm text-gray-700 space-y-1">
                      {(route.stops ?? [])
                        .slice()
                        .sort((a, b) => a.stopNumber - b.stopNumber)
                        .map((s) => (
                          <li key={`${s.stopNumber}-${s.stopName}`} className="flex items-center gap-2">
                            <MapPin className="w-3 h-3 text-green-600" />
                            {s.stopNumber}. {s.stopName}
                            {s.address ? <span className="text-gray-500">· {s.address}</span> : null}
                          </li>
                        ))}
                      {(route.stops ?? []).length === 0 && <li className="text-gray-500">No stops recorded on this route.</li>}
                    </ol>
                  )}

                  <div className="flex gap-2">
                    <button disabled={busy === route.id} onClick={() => optimize(route)} className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm disabled:opacity-50">
                      {busy === route.id ? 'Optimising…' : 'Apply Route'}
                    </button>
                    <button onClick={() => setOpen(open === route.id ? null : route.id)} className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 text-sm">
                      {open === route.id ? 'Hide Details' : 'View Details'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
