'use client';

import { dateTimeText } from '@/lib/date-text';
import React from 'react';
import { osmUrl } from '@/services/gps-tracking.service';

export interface GeoMarker {
  id: string;
  latitude: number;
  longitude: number;
  label: string;
  /** Tailwind-free colour, used as the SVG fill. */
  color?: string;
  title?: string;
  kind?: 'origin' | 'destination' | 'vehicle' | 'point' | 'current';
  onSelect?: () => void;
}

interface Props {
  /** Polyline, oldest first. */
  path?: Array<{ latitude: number; longitude: number; recordedAt?: string; speed?: number | null }>;
  markers?: GeoMarker[];
  /** Radius ring around the destination (metres). */
  geofence?: { latitude: number; longitude: number; radiusMeters: number };
  height?: number;
  emptyText?: string;
}

const W = 800;
const PAD = 36;

/**
 * Plain SVG map: an equirectangular projection fitted to the data, with
 * every point and marker linking to OpenStreetMap. No map library or tiles.
 */
export default function GeoMap({ path = [], markers = [], geofence, height = 380, emptyText = 'No positions yet' }: Props) {
  const H = height;
  const all = [
    ...path.map((p) => [p.latitude, p.longitude] as const),
    ...markers.map((m) => [m.latitude, m.longitude] as const),
  ].filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b));

  if (!all.length) {
    return (
      <div className="flex items-center justify-center rounded-lg border border-dashed border-gray-300 bg-gray-50 text-sm text-gray-500" style={{ height }}>
        {emptyText}
      </div>
    );
  }

  let minLat = Math.min(...all.map((p) => p[0]));
  let maxLat = Math.max(...all.map((p) => p[0]));
  let minLng = Math.min(...all.map((p) => p[1]));
  let maxLng = Math.max(...all.map((p) => p[1]));
  // At least ~1 km of view, so a single point is not a division by zero.
  const minSpan = 0.01;
  if (maxLat - minLat < minSpan) { const c = (maxLat + minLat) / 2; minLat = c - minSpan / 2; maxLat = c + minSpan / 2; }
  if (maxLng - minLng < minSpan) { const c = (maxLng + minLng) / 2; minLng = c - minSpan / 2; maxLng = c + minSpan / 2; }
  // Equirectangular: shrink longitude by cos(latitude) so shapes are not stretched.
  const k = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180) || 1;
  const spanX = (maxLng - minLng) * k;
  const spanY = maxLat - minLat;
  const scale = Math.min((W - 2 * PAD) / spanX, (H - 2 * PAD) / spanY);
  const offX = (W - spanX * scale) / 2;
  const offY = (H - spanY * scale) / 2;
  const x = (lng: number) => offX + (lng - minLng) * k * scale;
  const y = (lat: number) => H - (offY + (lat - minLat) * scale);

  const line = path.map((p) => `${x(p.longitude).toFixed(1)},${y(p.latitude).toFixed(1)}`).join(' ');
  // Thin the clickable dots on long traces.
  const step = Math.max(1, Math.ceil(path.length / 150));
  const fenceR = geofence ? (geofence.radiusMeters / 111_320) * scale : 0;

  return (
    <div className="w-full overflow-hidden rounded-lg border border-gray-200 bg-sky-50">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="Map">
        <defs>
          <pattern id="geomap-grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#dbeafe" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width={W} height={H} fill="url(#geomap-grid)" />
        {geofence && (
          <circle cx={x(geofence.longitude)} cy={y(geofence.latitude)} r={Math.max(fenceR, 6)} fill="#22c55e22" stroke="var(--chart-4)" strokeDasharray="4 3" />
        )}
        {path.length > 1 && <polyline points={line} fill="none" stroke="var(--chart-1)" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />}
        {path.map((p, i) =>
          i % step === 0 || i === path.length - 1 ? (
            <a key={`p${i}`} href={osmUrl(p.latitude, p.longitude)} target="_blank" rel="noopener noreferrer">
              <circle cx={x(p.longitude)} cy={y(p.latitude)} r={3.5} fill="var(--chart-1)">
                <title>
                  {`${p.recordedAt ? dateTimeText(p.recordedAt) : ''} ${Number(p.latitude ?? 0).toFixed(5)}, ${Number(p.longitude ?? 0).toFixed(5)}${p.speed != null ? ` · ${Math.round(p.speed)} km/h` : ''}`}
                </title>
              </circle>
            </a>
          ) : null,
        )}
        {markers.map((m) => {
          const cx = x(m.longitude);
          const cy = y(m.latitude);
          const fill = m.color ?? (m.kind === 'origin' ? 'var(--chart-4)' : m.kind === 'destination' ? 'var(--chart-6)' : 'var(--chart-2)');
          const body = (
            <g>
              <circle cx={cx} cy={cy} r={m.kind === 'vehicle' || m.kind === 'current' ? 9 : 7} fill={fill} stroke="#fff" strokeWidth={2} />
              <text x={cx + 11} y={cy + 4} fontSize={12} fill="#111827" style={{ paintOrder: 'stroke', stroke: '#fff', strokeWidth: 3 }}>
                {m.label}
              </text>
              <title>{m.title ?? `${m.label} (${Number(m.latitude ?? 0).toFixed(5)}, ${Number(m.longitude ?? 0).toFixed(5)})`}</title>
            </g>
          );
          return m.onSelect ? (
            <g key={m.id} onClick={m.onSelect} className="cursor-pointer">{body}</g>
          ) : (
            <a key={m.id} href={osmUrl(m.latitude, m.longitude)} target="_blank" rel="noopener noreferrer">{body}</a>
          );
        })}
      </svg>
      <div className="flex justify-between border-t border-gray-200 bg-white px-3 py-1 text-xs text-gray-500">
        <span>
          {minLat.toFixed(3)}..{maxLat.toFixed(3)} N, {minLng.toFixed(3)}..{maxLng.toFixed(3)} E
        </span>
        <span>Click a point to open it on OpenStreetMap</span>
      </div>
    </div>
  );
}
