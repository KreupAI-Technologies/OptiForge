'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Save, Shield, Search, Users, CheckCircle, AlertTriangle } from 'lucide-react';
import { RoleService, type Permission, type Role } from '@/services/role.service';
import { RolePermissionMatrix } from '@/components/it-admin/RolePermissionMatrix';

/** Grant and revoke permissions per role (module x action grid of the real catalogue). */
export default function RolePermissionsPage() {
  const router = useRouter();
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [roleId, setRoleId] = useState<string>('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    let live = true;
    Promise.all([RoleService.getAllRoles(), RoleService.getAllPermissions()])
      .then(([r, p]) => {
        if (!live) return;
        setRoles(r);
        setPermissions(p);
        if (r.length) setRoleId(r[0].id);
      })
      .catch((err) => live && setMessage({ type: 'error', text: err instanceof Error ? err.message : 'Failed to load roles' }))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, []);

  // Each role's own permissions come from its detail record.
  useEffect(() => {
    if (!roleId) return;
    let live = true;
    RoleService.getRoleById(roleId)
      .then((r) => {
        if (!live) return;
        setRoles((rows) => rows.map((x) => (x.id === r.id ? { ...x, ...r } : x)));
        setSelected(new Set((r.permissions ?? []).map((p) => p.id)));
      })
      .catch((err) => live && setMessage({ type: 'error', text: err instanceof Error ? err.message : 'Failed to load the role' }));
    return () => {
      live = false;
    };
  }, [roleId]);

  const current = roles.find((r) => r.id === roleId);

  const save = async () => {
    if (!current) return;
    setSaving(true);
    setMessage(null);
    try {
      await RoleService.updateRole(current.id, { permissionIds: [...selected] });
      setMessage({ type: 'success', text: `Permissions saved for ${current.name}.` });
    } catch (err) {
      setMessage({ type: 'error', text: err instanceof Error ? err.message : 'Failed to save permissions' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 px-3 py-2">
      <div className="mb-3 flex items-center gap-2">
        <button onClick={() => router.back()} className="p-2 hover:bg-gray-100 rounded-lg" aria-label="Back">
          <ArrowLeft className="w-5 h-5 text-gray-600" />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Role Permissions</h1>
          <p className="text-sm text-gray-500 mt-1">Grant and revoke what each role can do</p>
        </div>
      </div>

      {message && (
        <div
          className={`mb-3 flex items-center gap-2 rounded-lg border p-3 text-sm ${
            message.type === 'success' ? 'border-green-200 bg-green-50 text-green-800' : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {message.type === 'success' ? <CheckCircle className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
          {message.text}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-4">
          <div className="rounded-lg border border-gray-200 bg-white p-2 lg:col-span-1">
            {roles.length === 0 && <p className="p-2 text-sm text-gray-500">No roles yet.</p>}
            {roles.map((r) => (
              <button
                key={r.id}
                onClick={() => setRoleId(r.id)}
                className={`mb-1 w-full rounded-lg px-3 py-2 text-left ${
                  r.id === roleId ? 'bg-blue-50 ring-1 ring-blue-300' : 'hover:bg-gray-50'
                }`}
              >
                <div className="flex items-center gap-2 font-medium text-gray-900">
                  <Shield className="h-4 w-4 text-blue-600" />
                  {r.name}
                </div>
                <div className="mt-0.5 flex items-center gap-1 text-xs text-gray-500">
                  <Users className="h-3 w-3" />
                  {r.userCount} users{r.isSystemRole ? ' · system' : ''}
                </div>
              </button>
            ))}
          </div>

          <div className="rounded-lg border border-gray-200 bg-white p-4 lg:col-span-3">
            {current && (
              <>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-gray-900">{current.name}</h2>
                    <p className="text-sm text-gray-500">{current.description}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="relative">
                      <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                      <input
                        value={filter}
                        onChange={(e) => setFilter(e.target.value)}
                        placeholder="Filter modules"
                        className="rounded-lg border border-gray-300 py-1.5 pl-8 pr-3 text-sm"
                      />
                    </div>
                    {!current.isSystemRole && (
                      <button
                        onClick={save}
                        disabled={saving}
                        className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 disabled:opacity-50"
                      >
                        <Save className="h-4 w-4" />
                        {saving ? 'Saving…' : 'Save'}
                      </button>
                    )}
                  </div>
                </div>
                {current.isSystemRole && (
                  <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-2 text-sm text-amber-800">
                    System roles are managed by the platform and cannot be changed.
                  </p>
                )}
                <RolePermissionMatrix
                  permissions={permissions}
                  selected={selected}
                  onChange={setSelected}
                  readOnly={current.isSystemRole}
                  filter={filter}
                />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
