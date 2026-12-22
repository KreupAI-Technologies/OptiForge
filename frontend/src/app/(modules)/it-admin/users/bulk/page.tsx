'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Upload, Download, CheckCircle, AlertCircle, Shield } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { userManagementService, UserStatus, type User } from '@/services/user-management.service';
import { RoleService, RoleStatus, type Role } from '@/services/role.service';

interface BulkUserRow {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  department: string;
  role: string;
  password: string;
}

interface RowResult {
  email: string;
  ok: boolean;
  note: string;
}

const TEMPLATE_HEADER = 'firstName,lastName,email,phone,department,role,password';

/** CSV rows by header name (any column order); role = role code, name or id. */
function parseUsersCsv(text: string): BulkUserRow[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return [];
  const header = lines[0].split(',').map((h) => h.trim().replace(/[\s_]/g, '').toLowerCase());
  const col = (cells: string[], ...names: string[]) => {
    const i = header.findIndex((h) => names.includes(h));
    return i >= 0 ? (cells[i] ?? '').trim() : '';
  };
  return lines.slice(1).map((line) => {
    const cells = line.split(',');
    return {
      firstName: col(cells, 'firstname'),
      lastName: col(cells, 'lastname'),
      email: col(cells, 'email'),
      phone: col(cells, 'phone', 'mobile'),
      department: col(cells, 'department'),
      role: col(cells, 'role', 'rolecode'),
      password: col(cells, 'password'),
    };
  });
}

export default function BulkUsersPage() {
  const router = useRouter();
  const [operation, setOperation] = useState<'import' | 'export' | 'roles'>('import');
  const [roles, setRoles] = useState<Role[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  // import
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<BulkUserRow[]>([]);
  const [results, setResults] = useState<RowResult[]>([]);
  const [busy, setBusy] = useState(false);

  // export
  const [withContact, setWithContact] = useState(true);
  const [withOrg, setWithOrg] = useState(true);
  const [withDates, setWithDates] = useState(false);

  // set role
  const [department, setDepartment] = useState('all');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [targetRole, setTargetRole] = useState('');
  const [roleMessage, setRoleMessage] = useState<string | null>(null);

  const reloadUsers = () =>
    userManagementService
      .getAllUsers({ status: UserStatus.ACTIVE })
      .then((u) => setUsers(Array.isArray(u) ? u : []))
      .catch((err) => setLoadError(err instanceof Error ? err.message : 'Could not load users'));

  useEffect(() => {
    reloadUsers();
    RoleService.getAllRoles()
      .then((r) => setRoles(r.filter((x) => x.status === RoleStatus.ACTIVE)))
      .catch((err) => setLoadError(err instanceof Error ? err.message : 'Could not load roles'));
  }, []);

  const roleFor = (ref: string): Role | undefined => {
    const key = ref.trim().toLowerCase();
    return roles.find((r) => r.id === ref.trim() || (r.code ?? '').toLowerCase() === key || (r.name ?? '').toLowerCase() === key);
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFileName(file.name);
    setResults([]);
    const reader = new FileReader();
    reader.onload = () => setRows(parseUsersCsv(typeof reader.result === 'string' ? reader.result : '').filter((r) => r.email));
    reader.readAsText(file);
  };

  const rowProblem = (r: BulkUserRow): string | null => {
    if (!r.firstName || !r.lastName) return 'first and last name are required';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email)) return 'invalid email';
    if (!r.password) return 'password column is empty';
    if (r.role && !roleFor(r.role)) return `unknown role "${r.role}"`;
    return null;
  };

  const handleImport = async () => {
    setBusy(true);
    const out: RowResult[] = [];
    for (const r of rows) {
      const problem = rowProblem(r);
      if (problem) {
        out.push({ email: r.email, ok: false, note: problem });
        continue;
      }
      try {
        await userManagementService.createUser({
          email: r.email,
          firstName: r.firstName,
          lastName: r.lastName,
          phone: r.phone || undefined,
          department: r.department || undefined,
          roleId: r.role ? roleFor(r.role)?.id : undefined,
          password: r.password,
          mustChangePassword: true,
        });
        out.push({ email: r.email, ok: true, note: 'created' });
      } catch (err) {
        out.push({ email: r.email, ok: false, note: err instanceof Error ? err.message : 'failed' });
      }
    }
    setResults(out);
    setBusy(false);
    reloadUsers();
  };

  const handleExport = () => {
    exportToCsv(
      'users',
      users.map((u) => ({
        firstName: u.firstName,
        lastName: u.lastName,
        email: u.email,
        ...(withContact ? { phone: u.phone } : {}),
        ...(withOrg ? { department: u.department, jobTitle: u.jobTitle, role: u.roleName } : {}),
        ...(withDates ? { createdAt: u.createdAt, lastLogin: u.lastLogin ?? '' } : {}),
        status: u.status,
      })) as unknown as Record<string, unknown>[],
    );
  };

  const departments = useMemo(() => [...new Set(users.map((u) => u.department).filter(Boolean))].sort(), [users]);
  const scoped = users.filter((u) => department === 'all' || u.department === department);

  const applyRole = async () => {
    if (!targetRole || picked.size === 0) return;
    setBusy(true);
    setRoleMessage(null);
    let ok = 0;
    const failed: string[] = [];
    for (const id of picked) {
      try {
        await userManagementService.updateUser(id, { roleId: targetRole });
        ok++;
      } catch (err) {
        failed.push(`${users.find((u) => u.id === id)?.email ?? id}: ${err instanceof Error ? err.message : 'failed'}`);
      }
    }
    setRoleMessage(`Role set for ${ok} of ${picked.size} users.${failed.length ? ` Not changed: ${failed.join('; ')}` : ''}`);
    setPicked(new Set());
    setBusy(false);
    reloadUsers();
  };

  const downloadTemplate = () => {
    const sample = `${TEMPLATE_HEADER}\nJohn,Doe,john@example.com,+91-98765-43210,Operations,${roles[0]?.code ?? 'ROLE_CODE'},Temp#Pass2026`;
    const a = document.createElement('a');
    a.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(sample);
    a.download = 'users_template.csv';
    a.click();
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 p-3">
      <div className="mb-6 flex items-center gap-2">
        <button onClick={() => router.back()} className="rounded-lg p-2 text-slate-600 hover:bg-slate-200" aria-label="Back">
          <ArrowLeft className="h-6 w-6" />
        </button>
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Bulk User Operations</h1>
          <p className="mt-1 text-slate-600">Import users, export the user list, or set a role for many users at once</p>
        </div>
      </div>

      {loadError && (
        <div className="mb-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      <div className="mb-3 flex w-fit gap-2 rounded-lg border border-slate-200 bg-white p-1">
        {(['import', 'export', 'roles'] as const).map((op) => (
          <button
            key={op}
            onClick={() => setOperation(op)}
            className={`rounded-md px-4 py-2 font-medium ${operation === op ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:text-slate-900'}`}
          >
            {op === 'roles' ? 'Set role' : op.charAt(0).toUpperCase() + op.slice(1)}
          </button>
        ))}
      </div>

      {operation === 'import' && (
        <div className="space-y-3">
          <div className="rounded-lg border-2 border-dashed border-slate-300 bg-white p-8 text-center">
            <Upload className="mx-auto mb-2 h-12 w-12 text-slate-400" />
            <h3 className="mb-1 text-xl font-semibold text-slate-900">Upload CSV file</h3>
            <p className="mb-3 text-sm text-slate-600">
              Columns: {TEMPLATE_HEADER}. Role is a role code or name. Users must change the password at first login.
            </p>
            <input type="file" accept=".csv" onChange={handleFile} className="hidden" id="file-upload" />
            <label htmlFor="file-upload" className="inline-block cursor-pointer rounded-lg bg-emerald-600 px-3 py-2 font-medium text-white hover:bg-emerald-700">
              Choose file
            </label>
            <button onClick={downloadTemplate} className="ml-3 rounded-lg bg-slate-200 px-3 py-2 font-medium text-slate-900 hover:bg-slate-300">
              Download template
            </button>
            {fileName && <p className="mt-3 text-sm text-slate-700">{fileName}: {rows.length} rows</p>}
          </div>

          {rows.length > 0 && (
            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-left">
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">Email</th>
                    <th className="px-3 py-2">Department</th>
                    <th className="px-3 py-2">Role</th>
                    <th className="px-3 py-2">Check</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => {
                    const problem = rowProblem(r);
                    const result = results.find((x) => x.email === r.email);
                    return (
                      <tr key={i} className="border-b border-slate-100">
                        <td className="px-3 py-2">{r.firstName} {r.lastName}</td>
                        <td className="px-3 py-2">{r.email}</td>
                        <td className="px-3 py-2">{r.department}</td>
                        <td className="px-3 py-2">{r.role ? roleFor(r.role)?.name ?? r.role : '—'}</td>
                        <td className={`px-3 py-2 ${result ? (result.ok ? 'text-green-700' : 'text-red-700') : problem ? 'text-red-700' : 'text-slate-500'}`}>
                          {result ? result.note : problem ?? 'ready'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="mt-3 flex justify-end gap-3">
                <button onClick={() => { setRows([]); setResults([]); setFileName(null); }} className="rounded-lg bg-slate-200 px-3 py-2 font-medium">
                  Clear
                </button>
                <button
                  onClick={handleImport}
                  disabled={busy || results.length > 0}
                  className="rounded-lg bg-emerald-600 px-3 py-2 font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {busy ? 'Importing…' : `Import ${rows.filter((r) => !rowProblem(r)).length} users`}
                </button>
              </div>
              {results.length > 0 && (
                <p className="mt-2 flex items-center gap-2 text-sm text-slate-700">
                  <CheckCircle className="h-4 w-4 text-green-600" />
                  {results.filter((r) => r.ok).length} created, {results.filter((r) => !r.ok).length} not imported.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {operation === 'export' && (
        <div className="rounded-lg border border-slate-200 bg-white p-8">
          <h3 className="mb-2 text-lg font-semibold text-slate-900">Export users</h3>
          <div className="mb-3 space-y-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-slate-700">
            <label className="flex items-center gap-3">
              <input type="checkbox" checked={withContact} onChange={(e) => setWithContact(e.target.checked)} />
              Include contact information
            </label>
            <label className="flex items-center gap-3">
              <input type="checkbox" checked={withOrg} onChange={(e) => setWithOrg(e.target.checked)} />
              Include department, job title and role
            </label>
            <label className="flex items-center gap-3">
              <input type="checkbox" checked={withDates} onChange={(e) => setWithDates(e.target.checked)} />
              Include created and last login dates
            </label>
          </div>
          <button onClick={handleExport} disabled={users.length === 0} className="flex items-center gap-2 rounded-lg bg-emerald-600 px-8 py-3 font-medium text-white hover:bg-emerald-700 disabled:opacity-50">
            <Download className="h-5 w-5" />
            Export users ({users.length})
          </button>
        </div>
      )}

      {operation === 'roles' && (
        <div className="rounded-lg border border-slate-200 bg-white p-6">
          <h3 className="mb-1 flex items-center gap-2 text-lg font-semibold text-slate-900">
            <Shield className="h-5 w-5 text-emerald-600" />
            Set a role for many users
          </h3>
          <p className="mb-3 text-sm text-slate-600">Permissions come from roles: pick the users and the role they should hold. Their previous role is replaced.</p>
          <div className="mb-3 flex flex-wrap gap-3">
            <select value={department} onChange={(e) => setDepartment(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2">
              <option value="all">All departments</option>
              {departments.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
            <select value={targetRole} onChange={(e) => setTargetRole(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2">
              <option value="">Choose role</option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
            <button
              onClick={applyRole}
              disabled={busy || !targetRole || picked.size === 0}
              className="rounded-lg bg-emerald-600 px-4 py-2 font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {busy ? 'Applying…' : `Set role for ${picked.size} users`}
            </button>
          </div>
          {roleMessage && <p className="mb-3 text-sm text-slate-700">{roleMessage}</p>}
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left">
                <th className="px-3 py-2">
                  <input
                    type="checkbox"
                    aria-label="Select all"
                    checked={scoped.length > 0 && scoped.every((u) => picked.has(u.id))}
                    onChange={(e) => setPicked(e.target.checked ? new Set(scoped.map((u) => u.id)) : new Set())}
                  />
                </th>
                <th className="px-3 py-2">Name</th>
                <th className="px-3 py-2">Email</th>
                <th className="px-3 py-2">Department</th>
                <th className="px-3 py-2">Current role</th>
              </tr>
            </thead>
            <tbody>
              {scoped.map((u) => (
                <tr key={u.id} className="border-b border-slate-100">
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      aria-label={`Select ${u.email}`}
                      checked={picked.has(u.id)}
                      onChange={(e) => {
                        const next = new Set(picked);
                        if (e.target.checked) next.add(u.id);
                        else next.delete(u.id);
                        setPicked(next);
                      }}
                    />
                  </td>
                  <td className="px-3 py-2">{u.displayName}</td>
                  <td className="px-3 py-2">{u.email}</td>
                  <td className="px-3 py-2">{u.department || '—'}</td>
                  <td className="px-3 py-2">{u.roleName || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
