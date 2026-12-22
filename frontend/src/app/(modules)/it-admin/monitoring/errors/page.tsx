'use client';

import { dateTimeText } from '@/lib/date-text';
import { useCallback, useEffect, useState } from 'react';
import { Bug, CheckCircle2, Download, RefreshCw, RotateCcw, Search } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import {
  ErrorGroupDetailDto,
  ErrorGroupDto,
  ErrorStatsDto,
  ItAdminService,
} from '@/services/it-admin.service';

const statusClass: Record<string, string> = {
  open: 'bg-red-50 text-red-700 border-red-200',
  resolved: 'bg-green-50 text-green-700 border-green-200',
  ignored: 'bg-gray-100 text-gray-600 border-gray-200',
};

function when(iso?: string | null): string {
  return iso ? dateTimeText(iso) : '-';
}

function message(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

export default function ErrorTrackingPage() {
  const [groups, setGroups] = useState<ErrorGroupDto[]>([]);
  const [stats, setStats] = useState<ErrorStatsDto | null>(null);
  const [status, setStatus] = useState('open');
  const [source, setSource] = useState('all');
  const [days, setDays] = useState(7);
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, s] = await Promise.all([
        ItAdminService.getErrorGroups({ status, source, q: search || undefined, days }),
        ItAdminService.getErrorStats(),
      ]);
      setGroups(list);
      setStats(s);
    } catch (e) {
      setBanner({ type: 'error', text: message(e, 'Could not load errors') });
    } finally {
      setLoading(false);
    }
  }, [status, source, search, days]);

  useEffect(() => {
    void load();
  }, [load]);

  const exportCsv = () =>
    exportToCsv(
      'server-errors',
      groups.map((g) => ({
        status: g.status,
        source: g.source,
        route: g.route ?? '',
        error: g.errorName,
        message: g.message,
        occurrences: g.occurrences,
        last24h: g.last24h,
        companies: g.companiesAffected,
        users: g.usersAffected,
        firstSeen: g.firstSeenAt,
        lastSeen: g.lastSeenAt,
        regressed: g.regressedAt ?? '',
        note: g.note ?? '',
      })),
    );

  return (
    <div className="p-6 max-w-[1600px] space-y-4">
      <div className="flex items-center gap-3">
        <div className="p-2 bg-red-100 rounded-lg">
          <Bug className="w-6 h-6 text-red-600" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Error Tracking</h1>
          <p className="text-sm text-gray-600">
            Every server error (HTTP 5xx) and every background job that gave up, grouped into issues. A resolved issue that
            happens again reopens. System administrators only.
          </p>
        </div>
      </div>

      {banner && (
        <div
          className={`rounded-lg border px-4 py-2 text-sm ${
            banner.type === 'success' ? 'border-green-200 bg-green-50 text-green-700' : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {banner.text}
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {(
          [
            ['Open issues', stats?.open],
            ['Came back after resolving', stats?.regressed],
            ['New in 24 h', stats?.new24h],
            ['Errors in 24 h', stats?.occurrences24h],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="text-xs text-gray-600">{label}</div>
            <div className="text-2xl font-bold text-gray-900 tabular-nums">{value ?? '-'}</div>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-4">
        <div className="flex flex-wrap gap-2 mb-3">
          <form
            className="relative flex-1 min-w-[240px]"
            onSubmit={(e) => {
              e.preventDefault();
              setSearch(q.trim());
            }}
          >
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search message, route or error type (Enter)"
              className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm"
            />
          </form>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg text-sm">
            <option value="open">Open</option>
            <option value="resolved">Resolved</option>
            <option value="ignored">Ignored</option>
            <option value="all">All</option>
          </select>
          <select value={source} onChange={(e) => setSource(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg text-sm">
            <option value="all">Requests and jobs</option>
            <option value="http">Requests (5xx)</option>
            <option value="job">Background jobs</option>
          </select>
          <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="px-3 py-2 border border-gray-300 rounded-lg text-sm">
            <option value={1}>Seen in 24 hours</option>
            <option value={7}>Seen in 7 days</option>
            <option value={30}>Seen in 30 days</option>
            <option value={90}>Seen in 90 days</option>
          </select>
          <button
            onClick={() => void load()}
            className="flex items-center gap-2 px-3 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button
            onClick={exportCsv}
            disabled={!groups.length}
            className="flex items-center gap-2 px-3 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50 disabled:opacity-50"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
        </div>

        {loading && !groups.length ? (
          <p className="text-sm text-gray-500 py-6">Loading...</p>
        ) : groups.length === 0 ? (
          <div className="text-center py-10 text-gray-500">
            <CheckCircle2 className="w-10 h-10 mx-auto mb-2 text-green-500" />
            <p className="text-sm">No server errors match.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {groups.map((g) => (
              <ErrorRow
                key={g.id}
                group={g}
                open={openId === g.id}
                onToggle={() => setOpenId(openId === g.id ? null : g.id)}
                onChanged={(text) => {
                  setBanner({ type: 'success', text });
                  void load();
                }}
                onError={(text) => setBanner({ type: 'error', text })}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ErrorRow({
  group,
  open,
  onToggle,
  onChanged,
  onError,
}: {
  group: ErrorGroupDto;
  open: boolean;
  onToggle: () => void;
  onChanged: (text: string) => void;
  onError: (text: string) => void;
}) {
  const [detail, setDetail] = useState<ErrorGroupDetailDto | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    ItAdminService.getErrorGroup(group.id)
      .then((d) => {
        if (active) {
          setDetail(d);
          setNote(d.note ?? '');
        }
      })
      .catch((e) => onError(message(e, 'Could not load the error')));
    return () => {
      active = false;
    };
  }, [open, group.id, group.lastSeenAt, onError]);

  const change = async (status: 'open' | 'resolved' | 'ignored') => {
    setBusy(true);
    try {
      await ItAdminService.setErrorGroupStatus(group.id, status, note);
      onChanged(`Marked ${status}`);
    } catch (e) {
      onError(message(e, 'Could not change the error'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="border border-gray-200 rounded-lg">
      <button onClick={onToggle} className="w-full text-left p-3 hover:bg-gray-50">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`px-2 py-0.5 rounded border text-xs ${statusClass[group.status] ?? statusClass.open}`}>{group.status}</span>
          {group.regressedAt && group.status === 'open' && (
            <span className="px-2 py-0.5 rounded border text-xs bg-orange-50 text-orange-700 border-orange-200">came back</span>
          )}
          <span className="text-xs text-gray-500 uppercase">{group.source === 'job' ? 'job' : 'request'}</span>
          <span className="font-mono text-xs text-gray-700">{group.route ?? '-'}</span>
          <span className="ml-auto text-xs text-gray-500">
            {group.occurrences} total, {group.last24h} in 24 h · last {when(group.lastSeenAt)}
          </span>
        </div>
        <div className="mt-1 text-sm text-gray-900">
          <span className="font-medium">{group.errorName}:</span> {group.message}
        </div>
      </button>
      {open && (
        <div className="px-3 pb-3 border-t border-gray-100 text-sm space-y-3">
          <dl className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-3 text-xs">
            <div>
              <dt className="text-gray-500">First seen</dt>
              <dd>{when(group.firstSeenAt)}</dd>
            </div>
            <div>
              <dt className="text-gray-500">Companies / users affected</dt>
              <dd>
                {group.companiesAffected} / {group.usersAffected} (stored occurrences)
              </dd>
            </div>
            <div>
              <dt className="text-gray-500">Where in the code</dt>
              <dd className="font-mono break-all">{group.topFrame ?? '-'}</dd>
            </div>
            <div>
              <dt className="text-gray-500">Last correlation id</dt>
              <dd className="font-mono break-all">{group.lastCorrelationId ?? '-'}</dd>
            </div>
            {group.resolvedBy && (
              <div>
                <dt className="text-gray-500">{group.status === 'open' ? 'Last closed by' : 'Closed by'}</dt>
                <dd>
                  {group.resolvedBy}, {when(group.resolvedAt)}
                </dd>
              </div>
            )}
          </dl>
          {detail?.sampleStack && (
            <pre className="text-xs bg-gray-900 text-gray-100 rounded p-3 overflow-x-auto max-h-64">{detail.sampleStack}</pre>
          )}
          {detail && (detail.recent ?? []).length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-gray-500 border-b border-gray-200">
                    <th className="py-1 pr-3">When</th>
                    <th className="py-1 pr-3">Request / job</th>
                    <th className="py-1 pr-3">Status</th>
                    <th className="py-1 pr-3">Company</th>
                    <th className="py-1 pr-3">User</th>
                    <th className="py-1 pr-3">Correlation id</th>
                  </tr>
                </thead>
                <tbody>
                  {(detail.recent ?? []).map((o) => (
                    <tr key={o.id} className="border-b border-gray-100">
                      <td className="py-1 pr-3">{when(o.at)}</td>
                      <td className="py-1 pr-3 font-mono">
                        {o.method} {o.path}
                      </td>
                      <td className="py-1 pr-3">{o.status ?? '-'}</td>
                      <td className="py-1 pr-3 font-mono">{o.companyId ?? '-'}</td>
                      <td className="py-1 pr-3 font-mono">{o.userId ?? '-'}</td>
                      <td className="py-1 pr-3 font-mono">{o.correlationId ?? '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            placeholder="Note (cause, fix, ticket...)"
            className="w-full border border-gray-300 rounded-lg p-2 text-sm"
          />
          <div className="flex gap-2">
            {group.status !== 'resolved' && (
              <button
                onClick={() => change('resolved')}
                disabled={busy}
                className="px-3 py-1.5 border border-green-300 text-green-700 rounded-lg text-sm hover:bg-green-50"
              >
                Resolve
              </button>
            )}
            {group.status !== 'ignored' && (
              <button
                onClick={() => change('ignored')}
                disabled={busy}
                className="px-3 py-1.5 border border-gray-300 text-gray-700 rounded-lg text-sm hover:bg-gray-50"
              >
                Ignore
              </button>
            )}
            {group.status !== 'open' && (
              <button
                onClick={() => change('open')}
                disabled={busy}
                className="flex items-center gap-1 px-3 py-1.5 border border-gray-300 text-gray-700 rounded-lg text-sm hover:bg-gray-50"
              >
                <RotateCcw className="w-4 h-4" /> Reopen
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
