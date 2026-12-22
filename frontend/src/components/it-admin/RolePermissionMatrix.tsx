'use client';

import React, { useMemo } from 'react';
import type { Permission } from '@/services/role.service';

export const PERMISSION_ACTIONS = ['view', 'create', 'edit', 'delete', 'approve', 'export'] as const;

export interface PermissionRow {
  module: string;
  /** action -> permission (only actions that exist for the module) */
  cells: Record<string, Permission>;
}

/** Permissions laid out as module rows by action columns. */
export function permissionRows(permissions: Permission[]): { rows: PermissionRow[]; actions: string[] } {
  const byModule = new Map<string, Record<string, Permission>>();
  const extra = new Set<string>();
  for (const p of permissions) {
    const action = (p.action ?? p.actions?.[0] ?? '').toLowerCase();
    if (!p.module || !action) continue;
    if (!(PERMISSION_ACTIONS as readonly string[]).includes(action)) extra.add(action);
    byModule.set(p.module, { ...(byModule.get(p.module) ?? {}), [action]: p });
  }
  const actions = [...PERMISSION_ACTIONS.filter((a) => [...byModule.values()].some((c) => c[a])), ...[...extra].sort()];
  const rows = [...byModule.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([module, cells]) => ({ module, cells }));
  return { rows, actions };
}

const label = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function RolePermissionMatrix({
  permissions,
  selected,
  onChange,
  readOnly = false,
  filter = '',
}: {
  permissions: Permission[];
  selected: Set<string>;
  onChange: (next: Set<string>) => void;
  readOnly?: boolean;
  filter?: string;
}) {
  const { rows, actions } = useMemo(() => permissionRows(permissions), [permissions]);
  const q = filter.trim().toLowerCase();
  const visible = q ? rows.filter((r) => (r.module ?? '').toLowerCase().includes(q)) : rows;

  const toggle = (ids: string[], on: boolean) => {
    const next = new Set(selected);
    ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
    onChange(next);
  };

  if (rows.length === 0) {
    return <p className="text-sm text-gray-500">No permissions are defined yet.</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-gray-200 text-sm">
        <thead className="bg-gray-50">
          <tr>
            <th className="px-3 py-2 text-left font-semibold text-gray-700">Module</th>
            {actions.map((a) => (
              <th key={a} className="px-3 py-2 text-center font-semibold text-gray-700">
                {label(a)}
              </th>
            ))}
            {!readOnly && <th className="px-3 py-2 text-center font-semibold text-gray-700">All</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {visible.map((row) => {
            const ids = Object.values(row.cells).map((p) => p.id);
            const all = ids.every((id) => selected.has(id));
            return (
              <tr key={row.module} className="hover:bg-gray-50">
                <td className="px-3 py-2 font-medium text-gray-900">{label(row.module)}</td>
                {actions.map((a) => {
                  const p = row.cells[a];
                  return (
                    <td key={a} className="px-3 py-2 text-center">
                      {p ? (
                        <input
                          type="checkbox"
                          aria-label={`${row.module} ${a}`}
                          title={p.description || p.code}
                          checked={selected.has(p.id)}
                          disabled={readOnly}
                          onChange={(e) => toggle([p.id], e.target.checked)}
                          className="h-4 w-4"
                        />
                      ) : (
                        <span className="text-gray-300">—</span>
                      )}
                    </td>
                  );
                })}
                {!readOnly && (
                  <td className="px-3 py-2 text-center">
                    <input
                      type="checkbox"
                      aria-label={`All ${row.module}`}
                      checked={all}
                      onChange={(e) => toggle(ids, e.target.checked)}
                      className="h-4 w-4"
                    />
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
