'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Save, Shield, AlertTriangle, Search } from 'lucide-react';
import { RoleService, RoleStatus, roleCodeFrom, type Permission, type Role } from '@/services/role.service';
import { RolePermissionMatrix } from '@/components/it-admin/RolePermissionMatrix';

/**
 * Create a role, or view / edit one (?roleId=...&mode=view|edit). The
 * permission grid is the real permission catalogue (module x action).
 */
function RoleForm() {
  const router = useRouter();
  const params = useSearchParams();
  const roleId = params.get('roleId');
  const mode: 'create' | 'edit' | 'view' = roleId ? (params.get('mode') === 'view' ? 'view' : 'edit') : 'create';

  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [role, setRole] = useState<Role | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [codeTouched, setCodeTouched] = useState(false);
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<RoleStatus>(RoleStatus.ACTIVE);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const [perms, existing] = await Promise.all([
          RoleService.getAllPermissions(),
          roleId ? RoleService.getRoleById(roleId) : Promise.resolve(null),
        ]);
        if (!live) return;
        setPermissions(perms);
        if (existing) {
          setRole(existing);
          setName(existing.name);
          setCode(existing.code);
          setDescription(existing.description ?? '');
          setStatus(existing.status);
          setSelected(new Set((existing.permissions ?? []).map((p) => p.id)));
        }
      } catch (err) {
        if (live) setError(err instanceof Error ? err.message : 'Could not load the role');
      } finally {
        if (live) setLoading(false);
      }
    })();
    return () => {
      live = false;
    };
  }, [roleId]);

  const readOnly = mode === 'view' || Boolean(role?.isSystemRole);

  const save = async () => {
    if (!name.trim()) return setError('Enter a role name');
    const roleCode = code.trim() || roleCodeFrom(name);
    if (!/^[A-Z0-9_]+$/.test(roleCode)) return setError('Role code may contain uppercase letters, digits and underscores only');
    const permissionIds = [...selected];
    const modules = [...new Set(permissions.filter((p) => selected.has(p.id)).map((p) => p.module))];
    setSaving(true);
    setError(null);
    try {
      if (mode === 'create') {
        await RoleService.createRole({
          code: roleCode,
          name: name.trim(),
          description: description.trim(),
          permissionIds,
          status,
          applicableModules: modules,
        });
      } else if (roleId) {
        await RoleService.updateRole(roleId, {
          name: name.trim(),
          description: description.trim(),
          status,
          permissionIds,
          applicableModules: modules,
        });
      }
      router.push('/it-admin/roles');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the role');
    } finally {
      setSaving(false);
    }
  };

  const title = mode === 'create' ? 'Create Role' : mode === 'edit' ? 'Edit Role' : 'Role';

  return (
    <div className="min-h-screen bg-gray-50 px-3 py-2">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button onClick={() => router.back()} className="p-2 hover:bg-gray-100 rounded-lg" aria-label="Back">
            <ArrowLeft className="w-5 h-5 text-gray-600" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <Shield className="w-6 h-6 text-blue-600" />
              {title}
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              {selected.size} of {permissions.length} permissions granted
            </p>
          </div>
        </div>
        {!readOnly && (
          <button
            onClick={save}
            disabled={saving || loading}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving…' : 'Save role'}
          </button>
        )}
      </div>

      {error && (
        <div className="mb-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertTriangle className="h-4 w-4" />
          {error}
        </div>
      )}
      {role?.isSystemRole && (
        <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          System roles are managed by the platform and cannot be changed.
        </div>
      )}

      {loading ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : (
        <>
          <div className="mb-3 grid grid-cols-1 gap-3 rounded-lg border border-gray-200 bg-white p-4 md:grid-cols-3">
            <label className="block text-sm">
              <span className="font-medium text-gray-700">Role name *</span>
              <input
                value={name}
                disabled={readOnly}
                onChange={(e) => {
                  setName(e.target.value);
                  if (mode === 'create' && !codeTouched) setCode(roleCodeFrom(e.target.value));
                }}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                placeholder="e.g. Store Supervisor"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-gray-700">Code *</span>
              <input
                value={code}
                disabled={readOnly || mode !== 'create'}
                onChange={(e) => {
                  setCodeTouched(true);
                  setCode(e.target.value.toUpperCase());
                }}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 font-mono"
                placeholder="STORE_SUPERVISOR"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-gray-700">Status</span>
              <select
                value={status}
                disabled={readOnly}
                onChange={(e) => setStatus(e.target.value as RoleStatus)}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              >
                <option value={RoleStatus.ACTIVE}>Active</option>
                <option value={RoleStatus.INACTIVE}>Inactive</option>
              </select>
            </label>
            <label className="block text-sm md:col-span-3">
              <span className="font-medium text-gray-700">Description</span>
              <textarea
                value={description}
                disabled={readOnly}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              />
            </label>
          </div>

          <div className="rounded-lg border border-gray-200 bg-white p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-gray-900">Permissions</h2>
              <div className="relative">
                <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder="Filter modules"
                  className="rounded-lg border border-gray-300 py-1.5 pl-8 pr-3 text-sm"
                />
              </div>
            </div>
            <RolePermissionMatrix
              permissions={permissions}
              selected={selected}
              onChange={setSelected}
              readOnly={readOnly}
              filter={filter}
            />
          </div>
        </>
      )}
    </div>
  );
}

export default function CreateRolePage() {
  return (
    <Suspense fallback={<div className="p-4 text-sm text-gray-500">Loading…</div>}>
      <RoleForm />
    </Suspense>
  );
}
