'use client';

import { dateTimeText } from '@/lib/date-text';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, CheckCircle2, Circle, KeyRound, Mail, RefreshCw, RotateCcw, Shield, Users } from 'lucide-react';
import {
  ItAdminService,
  type TwoFactorOverviewDto,
  type TwoFactorState,
  type TwoFactorUserDto,
} from '@/services/it-admin.service';

const STATE: Record<TwoFactorState, { label: string; cls: string; Icon: typeof CheckCircle2 }> = {
  set_up: { label: 'Set up', cls: 'bg-green-50 text-green-700 border-green-200', Icon: CheckCircle2 },
  required_missing: { label: 'Required, not set up', cls: 'bg-red-50 text-red-700 border-red-200', Icon: AlertTriangle },
  optional_missing: { label: 'Not set up', cls: 'bg-gray-50 text-gray-600 border-gray-200', Icon: Circle },
};

function StateBadge({ state }: { state: TwoFactorState }) {
  const s = STATE[state] ?? STATE.optional_missing;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-xs font-medium ${s.cls}`}>
      <s.Icon className="w-3.5 h-3.5" />
      {s.label}
    </span>
  );
}

function Tile({ label, value, hint }: { label: string; value: number; hint: string }) {
  return (
    <div className="bg-white border border-gray-200 rounded-lg p-4">
      <div className="text-sm text-gray-600">{label}</div>
      <div className="text-2xl font-semibold text-gray-900 mt-1">{value}</div>
      <div className="text-xs text-gray-500 mt-1">{hint}</div>
    </div>
  );
}

type Filter = 'all' | TwoFactorState;

export default function TwoFactorPage() {
  const [data, setData] = useState<TwoFactorOverviewDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [confirmReset, setConfirmReset] = useState<TwoFactorUserDto | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await ItAdminService.getTwoFactorOverview());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load two-factor status');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const rows = useMemo(
    () => (data?.users ?? []).filter((u) => filter === 'all' || u.state === filter),
    [data, filter],
  );

  const run = async (key: string, fn: () => Promise<string>) => {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      setNotice(await fn());
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed');
    } finally {
      setBusy(null);
    }
  };

  const togglePolicy = (everyoneRequired: boolean) =>
    run('policy', async () => {
      await ItAdminService.setTwoFactorPolicy(everyoneRequired);
      return everyoneRequired
        ? 'Two-factor is now required for everyone in this company.'
        : 'Two-factor is now required only for the roles listed.';
    });

  const remind = (u: TwoFactorUserDto) =>
    run(`remind:${u.id}`, async () => {
      const r = await ItAdminService.remindTwoFactor(u.id);
      return `Reminder ${r.status === 'sent' ? 'sent' : r.status} to ${r.to}.`;
    });

  const reset = (u: TwoFactorUserDto) =>
    run(`reset:${u.id}`, async () => {
      await ItAdminService.resetTwoFactor(u.id);
      setConfirmReset(null);
      return `Two-factor cleared for ${u.name}. They set it up again at their next sign-in.`;
    });

  return (
    <div className="w-full h-full px-3 py-2 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Shield className="w-6 h-6 text-blue-600" />
            Two-factor sign-in
          </h1>
          <p className="text-sm text-gray-600 mt-1">
            Who has an authenticator app set up, read from each account. People set it up themselves from their own
            profile; here you can require it, remind people and clear a lost device.
          </p>
        </div>
        <button
          onClick={() => void load()}
          className="inline-flex items-center gap-2 px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50"
        >
          <RefreshCw className="w-4 h-4" />
          Refresh
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-sm text-red-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" />
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-lg border border-green-200 bg-green-50 text-sm text-green-700 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          {notice}
        </div>
      )}

      {!data && !error && <div className="text-sm text-gray-500">Loading…</div>}

      {data && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <Tile label="Users" value={data.summary.users} hint="Accounts in this company" />
            <Tile label="Set up" value={data.summary.setUp} hint="Authenticator app linked" />
            <Tile label="Required, not set up" value={data.summary.requiredMissing} hint="Will be asked at next sign-in" />
            <Tile label="Few recovery codes" value={data.summary.lowRecoveryCodes} hint="Fewer than 3 codes left" />
          </div>

          <div className="bg-white border border-gray-200 rounded-lg p-4 space-y-3">
            <h2 className="font-semibold text-gray-900 flex items-center gap-2">
              <KeyRound className="w-4 h-4" />
              Who must use it
            </h2>
            <div className="text-sm text-gray-700">
              Always required for these roles (set on the server):{' '}
              {(data.policy.requiredRoles ?? []).length ? (
                (data.policy.requiredRoles ?? []).map((r) => (
                  <span key={r} className="inline-block mr-1 px-2 py-0.5 rounded bg-gray-100 text-gray-800 text-xs">
                    {r}
                  </span>
                ))
              ) : (
                <span className="text-gray-500">none</span>
              )}
            </div>
            <label className="flex items-center gap-2 text-sm text-gray-800">
              <input
                type="checkbox"
                checked={data.policy.everyoneRequired}
                disabled={busy === 'policy'}
                onChange={(e) => void togglePolicy(e.target.checked)}
                className="w-4 h-4"
              />
              Require two-factor for everyone in this company
            </label>
            <p className="text-xs text-gray-500">
              This is the same setting as &quot;MFA required&quot; on the{' '}
              <Link href="/it-admin/security/password" className="text-blue-600 hover:underline">
                password policy
              </Link>{' '}
              page.
            </p>
          </div>

          <div className="bg-white border border-gray-200 rounded-lg">
            <div className="flex items-center justify-between p-4 border-b border-gray-200">
              <h2 className="font-semibold text-gray-900 flex items-center gap-2">
                <Users className="w-4 h-4" />
                People
              </h2>
              <select
                value={filter}
                onChange={(e) => setFilter(e.target.value as Filter)}
                className="text-sm border border-gray-300 rounded-lg px-2 py-1"
              >
                <option value="all">Everyone</option>
                <option value="required_missing">Required, not set up</option>
                <option value="optional_missing">Not set up</option>
                <option value="set_up">Set up</option>
              </select>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-gray-600">
                  <tr>
                    <th className="text-left px-4 py-2 font-medium">Person</th>
                    <th className="text-left px-4 py-2 font-medium">Two-factor</th>
                    <th className="text-left px-4 py-2 font-medium">Required</th>
                    <th className="text-left px-4 py-2 font-medium">Recovery codes left</th>
                    <th className="text-left px-4 py-2 font-medium">Last sign-in</th>
                    <th className="text-right px-4 py-2 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {rows.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-2">
                        <div className="font-medium text-gray-900">{u.name}</div>
                        <div className="text-xs text-gray-500">
                          {u.username}
                          {u.email ? ` · ${u.email}` : ''}
                          {u.status !== 'Active' ? ` · ${u.status}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-2">
                        <StateBadge state={u.state} />
                      </td>
                      <td className="px-4 py-2 text-gray-700">
                        {u.required ? (u.requiredByRole ? 'Yes (role)' : 'Yes (everyone)') : 'No'}
                      </td>
                      <td className="px-4 py-2 text-gray-700">
                        {u.enrolled ? (
                          <span className={u.lowRecoveryCodes ? 'text-orange-700 font-medium' : ''}>
                            {u.recoveryCodesLeft}
                            {u.lowRecoveryCodes ? ' (low)' : ''}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-2 text-gray-700">
                        {u.lastLoginAt ? dateTimeText(u.lastLoginAt) : 'Never'}
                      </td>
                      <td className="px-4 py-2 text-right whitespace-nowrap">
                        {!u.enrolled && (
                          <button
                            onClick={() => void remind(u)}
                            disabled={!u.email || busy === `remind:${u.id}`}
                            title={u.email ? 'Email a reminder to set up two-factor' : 'No email address on this account'}
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50"
                          >
                            <Mail className="w-3.5 h-3.5" />
                            Remind
                          </button>
                        )}
                        {u.enrolled && (
                          <button
                            onClick={() => setConfirmReset(u)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs border border-red-300 text-red-700 rounded hover:bg-red-50"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Reset
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-gray-500">
                        Nobody matches this filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {confirmReset && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-5 w-full max-w-md space-y-3">
            <h3 className="font-semibold text-gray-900">Reset two-factor for {confirmReset.name}?</h3>
            <p className="text-sm text-gray-700">
              Their authenticator link and recovery codes stop working now. Use this when they lost their phone. If
              two-factor is required for them, they set it up again at their next sign-in.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setConfirmReset(null)}
                className="px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={() => void reset(confirmReset)}
                disabled={busy === `reset:${confirmReset.id}`}
                className="px-3 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
              >
                Reset two-factor
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
