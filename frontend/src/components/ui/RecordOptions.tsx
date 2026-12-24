'use client';

import { useEffect, useState } from 'react';
import apiClient from '@/lib/api-client';

/**
 * <option> rows of a company's own records (customers, work centers, shifts...),
 * so a form never offers a name that is only written in the code. Put it inside a
 * <select> after the placeholder option. A saved value that is not among the
 * records stays selectable, so editing never drops it.
 */
export interface RecordRow {
  id: string;
  code: string;
  name: string;
  /** Warehouse of a storage location or zone. */
  parent?: string;
}

const text = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const zones = (r: any): RecordRow | null =>
  r.zone ? { id: text(r.zone), code: '', name: text(r.zone), parent: r.warehouseId } : null;

const SOURCES = {
  customers: ['/crm/customers', (r: any) => ({ id: r.id, code: r.customerCode, name: r.customerName })],
  vendors: ['/procurement/vendors', (r: any) => ({ id: r.id, code: r.vendorCode, name: r.vendorName })],
  workCenters: ['/production/work-center', (r: any) => ({ id: r.id, code: r.workCenterCode, name: r.workCenterName })],
  operations: ['/production/operation', (r: any) => ({ id: r.id, code: r.operationCode, name: r.operationName })],
  equipment: ['/production/equipment-health', (r: any) => ({ id: r.equipmentId, code: r.equipmentCode, name: r.equipmentName })],
  boms: ['/production/bom', (r: any) => ({ id: r.id, code: r.itemCode, name: r.itemName })],
  shifts: ['/hr/shifts', (r: any) => ({ id: r.id, code: r.code, name: r.name })],
  costCenters: ['/finance/cost-centers', (r: any) => ({ id: r.id, code: r.costCenterCode, name: r.costCenterName })],
  accounts: ['/finance/chart-of-accounts', (r: any) => ({ id: r.id, code: r.accountCode, name: r.accountName })],
  branches: ['/common-masters/branches', (r: any) => ({ id: r.id, code: '', name: r.name })],
  storageLocations: ['/inventory/stock-locations', (r: any) => ({ id: r.id, code: r.locationCode, name: r.locationName, parent: r.warehouseId })],
  zones: ['/inventory/stock-locations', zones],
} as const;

export type RecordKind = keyof typeof SOURCES;

/** Long enough for the pickers of one page to share a read, short enough to see a record that was just added. */
const SHARE_MS = 5_000;
const cache = new Map<string, Promise<any[]>>();

function load(path: string): Promise<any[]> {
  let p = cache.get(path);
  if (!p) {
    p = apiClient
      .get(path)
      .then((r: any) => (Array.isArray(r?.data) ? r.data : Array.isArray(r?.data?.data) ? r.data.data : []))
      .catch((e) => {
        cache.delete(path);
        throw e;
      });
    cache.set(path, p);
    setTimeout(() => cache.delete(path), SHARE_MS);
  }
  return p;
}

/** The records of one kind, sorted by name; `failed` when they can't be read. */
export function useRecords(kind: RecordKind): { rows: RecordRow[]; failed: boolean } {
  const [state, setState] = useState<{ rows: RecordRow[]; failed: boolean }>({ rows: [], failed: false });
  useEffect(() => {
    let live = true;
    const [path, map] = SOURCES[kind];
    load(path)
      .then((list) => {
        const seen = new Set<string>();
        const rows = list
          .map((r) => map(r) as RecordRow | null)
          .filter((r): r is RecordRow => !!r?.name)
          .map((r) => ({ ...r, id: text(r.id), code: text(r.code), name: text(r.name) }))
          .filter((r) => !seen.has(`${r.id}|${r.parent}`) && seen.add(`${r.id}|${r.parent}`))
          .sort((a, b) => a.name.localeCompare(b.name));
        if (live) setState({ rows, failed: false });
      })
      .catch(() => live && setState({ rows: [], failed: true }));
    return () => {
      live = false;
    };
  }, [kind]);
  return state;
}

export function RecordOptions({
  of,
  value,
  by = 'name',
  within,
}: {
  of: RecordKind;
  /** The select's current value, kept as an option if not in the list. */
  value?: string | null;
  /** What the option submits. */
  by?: 'id' | 'code' | 'name';
  /** Only the records of this warehouse. */
  within?: string;
}) {
  const { rows, failed } = useRecords(of);
  const options = new Map<string, string>();
  for (const r of rows) {
    if (within && r.parent !== within) continue;
    const v = r[by];
    if (v && !options.has(v)) options.set(v, r.code && r.code !== r.name ? `${r.code} - ${r.name}` : r.name);
  }
  return (
    <>
      {value && !options.has(value) && <option value={value}>{value}</option>}
      {failed && <option value="" disabled>The list could not be loaded</option>}
      {Array.from(options, ([v, label]) => (
        <option key={v} value={v}>{label}</option>
      ))}
    </>
  );
}

/** <option> rows of the values a loaded table holds in one column, for its filter. */
export function ColumnOptions<T>({ rows, column }: { rows: T[]; column: keyof T }) {
  const values = Array.from(new Set(rows.map((r) => text(r[column]).trim()).filter(Boolean)));
  return (
    <>
      {values.sort((a, b) => a.localeCompare(b)).map((v) => (
        <option key={v} value={v}>{v}</option>
      ))}
    </>
  );
}
