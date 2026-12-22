'use client';

import { dateTimeText } from '@/lib/date-text';
import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Check, Copy, ExternalLink, Globe, Lock, Play, Search, ShieldCheck, UserCheck } from 'lucide-react';
import { ItAdminService, type ApiCatalogueDto, type ApiRouteDto, type RouteAccessDto } from '@/services/it-admin.service';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';
const API_ORIGIN = API_BASE.replace(/\/api\/v\d+\/?$/, '');
const SWAGGER_URL = `${API_ORIGIN}/api/docs`;
const PAGE = 100;

const canTry = (r: { method: string; path: string }) => r.method === 'GET' && !/[:{*]/.test(r.path);
const keyOf = (r: { method: string; path: string }) => `${r.method} ${r.path}`;

const METHOD_CLS: Record<string, string> = {
  GET: 'bg-blue-50 text-blue-700 border-blue-200',
  POST: 'bg-green-50 text-green-700 border-green-200',
  PUT: 'bg-orange-50 text-orange-700 border-orange-200',
  PATCH: 'bg-purple-50 text-purple-700 border-purple-200',
  DELETE: 'bg-red-50 text-red-700 border-red-200',
};

type AccessFilter = 'all' | RouteAccessDto['kind'];

/** Who may call a route, as icon + words (never colour alone). */
function AccessLabel({ access }: { access: RouteAccessDto }) {
  switch (access.kind) {
    case 'public':
      return (
        <span className="inline-flex items-center gap-1 text-xs text-gray-700">
          <Globe className="w-3.5 h-3.5" /> Public
        </span>
      );
    case 'signed_in':
      return (
        <span className="inline-flex items-center gap-1 text-xs text-gray-700">
          <UserCheck className="w-3.5 h-3.5" /> Any signed-in user
        </span>
      );
    case 'permission':
      return (
        <span className="inline-flex items-center gap-1 text-xs text-gray-700">
          <ShieldCheck className="w-3.5 h-3.5" /> <span className="font-mono">{(access.codes ?? []).join(' + ')}</span>
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 text-xs text-gray-700">
          <Lock className="w-3.5 h-3.5" /> System admins only
        </span>
      );
  }
}

export default function ApiCataloguePage() {
  const router = useRouter();
  const [data, setData] = useState<ApiCatalogueDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('all');
  const [access, setAccess] = useState<AccessFilter>('all');
  const [usedOnly, setUsedOnly] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [tries, setTries] = useState<Record<string, { status: number | null; body: string; busy: boolean }>>({});

  useEffect(() => {
    ItAdminService.getApiCatalogue()
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load the API catalogue'));
  }, []);

  const tags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of data?.routes ?? []) counts.set(r.tag, (counts.get(r.tag) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [data]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.routes ?? []).filter(
      (r) =>
        (tag === 'all' || r.tag === tag) &&
        (access === 'all' || r.access.kind === access) &&
        (!usedOnly || r.requests > 0) &&
        (!q || `${r.method} ${r.path} ${r.summary ?? ''} ${r.tag}`.toLowerCase().includes(q)),
    );
  }, [data, query, tag, access, usedOnly]);

  useEffect(() => setShown(PAGE), [query, tag, access, usedOnly]);

  const copy = (text: string) => {
    void navigator.clipboard.writeText(text);
    setCopied(text);
    setTimeout(() => setCopied(null), 1500);
  };

  const tryRoute = async (r: ApiRouteDto) => {
    const k = keyOf(r);
    setTries((t) => ({ ...t, [k]: { status: null, body: '', busy: true } }));
    try {
      const res = await fetch(`${API_ORIGIN}${r.path}`, { credentials: 'include', headers: { Accept: 'application/json' } });
      const text = await res.text();
      let body = text;
      try {
        body = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        // not JSON
      }
      setTries((t) => ({ ...t, [k]: { status: res.status, body: body.slice(0, 20000), busy: false } }));
    } catch (e) {
      setTries((t) => ({ ...t, [k]: { status: null, body: e instanceof Error ? e.message : 'Request failed', busy: false } }));
    }
  };

  const used = data?.routes.filter((r) => r.requests > 0).length ?? 0;

  return (
    <div className="min-h-screen bg-gray-50 px-3 py-2 w-full max-w-full">
      <div className="mb-3 flex items-center gap-2">
        <button onClick={() => router.back()} className="p-2 hover:bg-gray-100 rounded-lg" aria-label="Back">
          <ArrowLeft className="w-5 h-5 text-gray-600" />
        </button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-gray-900">API catalogue</h1>
          <p className="text-sm text-gray-500 mt-1">
            Every route this server serves, read from its code, with who may call it.
          </p>
        </div>
        {data?.swaggerAvailable && (
          <a
            href={SWAGGER_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 border border-gray-300 bg-white text-gray-700 rounded-lg hover:bg-gray-50 text-sm font-medium flex items-center gap-2"
          >
            <ExternalLink className="w-4 h-4" />
            Swagger UI
          </a>
        )}
      </div>

      {error && <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>}
      {!data && !error && <p className="text-sm text-gray-500">Loading routes…</p>}

      {data && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-3">
            <div className="bg-white rounded-xl border border-gray-200 p-3">
              <p className="text-sm text-gray-600">Routes</p>
              <p className="text-2xl font-bold text-gray-900">{(data.total ?? 0).toLocaleString()}</p>
            </div>
            <div className="bg-white rounded-xl border border-gray-200 p-3">
              <p className="text-sm text-gray-600">Called on this server since {dateTimeText(data.usageSince)}</p>
              <p className="text-2xl font-bold text-gray-900">{used.toLocaleString()}</p>
            </div>
            <div className="bg-white rounded-xl border border-gray-200 p-3 text-sm text-gray-700">
              <p className="font-medium text-gray-900 mb-1">Authentication</p>
              <p>
                Sign in with <span className="font-mono">POST /api/v1/auth/login</span>. The browser keeps an HttpOnly
                cookie; other clients send <span className="font-mono">Authorization: Bearer &lt;access token&gt;</span>.
                Browser requests that change data are accepted only from the app&apos;s own origin.
              </p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-3 mb-3 flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search path, summary or area"
                className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm"
              />
            </div>
            <select value={tag} onChange={(e) => setTag(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg text-sm" aria-label="Area">
              <option value="all">All areas ({data.total})</option>
              {tags.map(([t, n]) => (
                <option key={t} value={t}>
                  {t} ({n})
                </option>
              ))}
            </select>
            <select
              value={access}
              onChange={(e) => setAccess(e.target.value as AccessFilter)}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
              aria-label="Access"
            >
              <option value="all">Any access</option>
              <option value="public">Public</option>
              <option value="signed_in">Any signed-in user</option>
              <option value="permission">Needs a permission</option>
              <option value="system_admin">System admins only</option>
            </select>
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={usedOnly} onChange={(e) => setUsedOnly(e.target.checked)} />
              Called on this server
            </label>
            <span className="text-sm text-gray-500">{(filtered.length ?? 0).toLocaleString()} shown</span>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-gray-500 border-b border-gray-200">
                  <th className="py-2 px-3">Route</th>
                  <th className="py-2 px-3">Area</th>
                  <th className="py-2 px-3">Who may call</th>
                  <th className="py-2 px-3 text-right">Requests</th>
                  <th className="py-2 px-3 text-right">Avg ms</th>
                  <th className="py-2 px-3 text-right">5xx</th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, shown).map((r) => {
                  const k = keyOf(r);
                  const t = tries[k];
                  return (
                    <React.Fragment key={k}>
                      <tr className="border-b border-gray-100 hover:bg-gray-50 cursor-pointer" onClick={() => setOpen(open === k ? null : k)}>
                        <td className="py-2 px-3">
                          <div className="flex items-center gap-2">
                            <span className={`px-2 py-0.5 rounded border text-xs font-bold ${METHOD_CLS[r.method] ?? 'bg-gray-50 text-gray-700 border-gray-200'}`}>
                              {r.method}
                            </span>
                            <span className="font-mono text-gray-900 break-all">{r.path}</span>
                          </div>
                          {r.summary && <p className="text-xs text-gray-500 mt-0.5">{r.summary}</p>}
                        </td>
                        <td className="py-2 px-3 text-gray-700">{r.tag}</td>
                        <td className="py-2 px-3">
                          <AccessLabel access={r.access} />
                        </td>
                        <td className="py-2 px-3 text-right tabular-nums">{(r.requests ?? 0).toLocaleString()}</td>
                        <td className="py-2 px-3 text-right tabular-nums">{r.avgMs ?? '-'}</td>
                        <td className="py-2 px-3 text-right tabular-nums">{r.errors5xx}</td>
                      </tr>
                      {open === k && (
                        <tr className="border-b border-gray-100 bg-gray-50">
                          <td colSpan={6} className="px-3 py-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                onClick={() => copy(`${API_ORIGIN}${r.path}`)}
                                className="px-3 py-1.5 border border-gray-300 bg-white rounded-lg text-xs font-medium flex items-center gap-1"
                              >
                                {copied === `${API_ORIGIN}${r.path}` ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                Copy URL
                              </button>
                              {canTry(r) ? (
                                <button
                                  onClick={() => void tryRoute(r)}
                                  disabled={t?.busy}
                                  className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-medium flex items-center gap-1 disabled:opacity-50"
                                >
                                  <Play className="w-3.5 h-3.5" />
                                  {t?.busy ? 'Sending…' : 'Send with my session'}
                                </button>
                              ) : (
                                <span className="text-xs text-gray-500">
                                  Only GET routes without path parameters can be sent from here
                                  {data.swaggerAvailable ? '; use Swagger UI for the rest.' : '.'}
                                </span>
                              )}
                            </div>
                            {t && !t.busy && (
                              <div className="mt-2">
                                <p className="text-xs font-semibold text-gray-700 mb-1">
                                  Response {t.status !== null && `(HTTP ${t.status})`}
                                </p>
                                <pre className="bg-gray-900 rounded-lg p-3 font-mono text-xs text-green-300 overflow-auto max-h-80">
                                  {t.body || '(empty)'}
                                </pre>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
            {filtered.length > shown && (
              <div className="p-3 text-center">
                <button onClick={() => setShown((n) => n + PAGE)} className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium hover:bg-gray-50">
                  Show {Math.min(PAGE, filtered.length - shown)} more
                </button>
              </div>
            )}
            {!filtered.length && <p className="p-6 text-center text-sm text-gray-500">No route matches these filters.</p>}
          </div>
        </>
      )}
    </div>
  );
}
