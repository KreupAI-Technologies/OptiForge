'use client';

import React, { useEffect, useRef, useState } from 'react';
import apiClient from '@/lib/api-client';
import { stockLocationService, type WarehouseOption } from '@/services/stock-location.service';

/** An item from the item master (/core/items), as a stock entry line needs it. */
export interface PickedItem {
  id: string;
  code: string;
  name: string;
  uom: string;
}

export function toPickedItem(raw: any): PickedItem {
  return {
    id: String(raw?.id ?? ''),
    code: String(raw?.itemCode ?? raw?.code ?? ''),
    name: String(raw?.itemName ?? raw?.name ?? ''),
    uom: String(raw?.baseUOM ?? raw?.uom ?? raw?.stockUOM ?? 'PCS'),
  };
}

export async function searchItems(search: string): Promise<PickedItem[]> {
  const { data } = await apiClient.get<any>('/core/items', { params: { search: search || undefined, limit: 20 } });
  const rows: any[] = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : [];
  return rows.map(toPickedItem).filter((i) => i.id);
}

/**
 * Item master lookup by code (exact, case-insensitive) or id. Used where a
 * screen collects an item code as text.
 */
export async function findItemByCode(codeOrId: string): Promise<PickedItem | null> {
  const key = codeOrId.trim().toLowerCase();
  if (!key) return null;
  const hits = await searchItems(codeOrId.trim());
  return hits.find((i) => (i.code ?? '').toLowerCase() === key || i.id === codeOrId.trim()) ?? null;
}

/** Search-as-you-type item picker over the item master. */
export function ItemPicker({
  value,
  onPick,
  placeholder = 'Search item code or name',
  className = '',
}: {
  value: PickedItem | null;
  onPick: (item: PickedItem | null) => void;
  placeholder?: string;
  className?: string;
}) {
  const [query, setQuery] = useState(value ? `${value.code} · ${value.name}` : '');
  const [hits, setHits] = useState<PickedItem[]>([]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    setQuery(value ? `${value.code} · ${value.name}` : '');
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const q = query.includes(' · ') ? '' : query.trim();
    const mine = ++seq.current;
    const t = setTimeout(() => {
      searchItems(q)
        .then((rows) => {
          if (mine === seq.current) {
            setHits(rows);
            setError(null);
          }
        })
        .catch((err) => mine === seq.current && setError(err instanceof Error ? err.message : 'Item search failed'));
    }, 250);
    return () => clearTimeout(t);
  }, [query, open]);

  return (
    <div className={`relative ${className}`}>
      <input
        type="text"
        value={query}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          if (value) onPick(null);
        }}
        placeholder={placeholder}
        className="w-full px-2 py-1 border border-gray-300 rounded text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
      />
      {open && (hits.length > 0 || error) && (
        <ul className="absolute z-20 mt-1 max-h-56 w-72 overflow-auto rounded border border-gray-200 bg-white shadow-lg">
          {error && <li className="px-2 py-1 text-xs text-red-600">{error}</li>}
          {hits.map((h) => (
            <li key={h.id}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onPick(h);
                  setOpen(false);
                }}
                className="w-full px-2 py-1 text-left text-sm hover:bg-blue-50"
              >
                <span className="font-medium">{h.code}</span> <span className="text-gray-600">{h.name}</span>
                <span className="ml-1 text-xs text-gray-400">{h.uom}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Active warehouses of the signed-in company. */
export function useWarehouseOptions(): { warehouses: WarehouseOption[]; error: string | null } {
  const [warehouses, setWarehouses] = useState<WarehouseOption[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    stockLocationService
      .warehouses()
      .then((rows) => live && setWarehouses((rows ?? []).filter((w) => !w.status || w.status === 'Active')))
      .catch((err) => live && setError(err instanceof Error ? err.message : 'Could not load warehouses'));
    return () => {
      live = false;
    };
  }, []);
  return { warehouses, error };
}

export function WarehouseSelect({
  value,
  onChange,
  warehouses,
  className = '',
}: {
  value: string;
  onChange: (id: string) => void;
  warehouses: WarehouseOption[];
  className?: string;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`px-2 py-1 border border-gray-300 rounded text-sm focus:outline-none focus:ring-1 focus:ring-blue-500 ${className}`}
    >
      <option value="">Warehouse</option>
      {warehouses.map((w) => (
        <option key={w.id} value={w.id}>
          {w.warehouseName || w.warehouseCode}
        </option>
      ))}
    </select>
  );
}

/**
 * One stock entry per warehouse: an entry has a single source or target
 * warehouse, so lines going to different warehouses are split.
 */
export function groupByWarehouse<T>(lines: T[], warehouseOf: (l: T) => string): Array<{ warehouseId: string; lines: T[] }> {
  const groups = new Map<string, T[]>();
  for (const l of lines) {
    const w = warehouseOf(l);
    groups.set(w, [...(groups.get(w) ?? []), l]);
  }
  return Array.from(groups, ([warehouseId, ls]) => ({ warehouseId, lines: ls }));
}
