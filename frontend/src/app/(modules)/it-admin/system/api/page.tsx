'use client';

import { sessionFetch } from '@/lib/session';
import { DataGrid } from '@/components/data-grid';
import { Button, buttonVariants } from '@/components/ui/button';
import { dateTimeText } from '@/lib/date-text';
import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Check, Copy, ExternalLink, Globe, Lock, Play, Search, ShieldCheck, UserCheck } from 'lucide-react';
import { ItAdminService, type ApiCatalogueDto, type ApiRouteDto, type RouteAccessDto } from '@/services/it-admin.service';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';
const API_ORIGIN = API_BASE.replace(/\/api\/v\d+\/?$/, '');
const SWAGGER_URL = `${API_ORIGIN}/api/docs`;
const PAGE = 100;

/** The route's full address to paste elsewhere; API_BASE can be a path on this origin. */
const fullUrl = (path: string) => new URL(`${API_ORIGIN}${path}`, window.location.origin).href;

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

  const copy = (key: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(null), 1500);
  };

  const tryRoute = async (r: ApiRouteDto) => {
    const k = keyOf(r);
    setTries((t) => ({ ...t, [k]: { status: null, body: '', busy: true } }));
    try {
      const res = await sessionFetch(`${API_ORIGIN}${r.path}`, { credentials: 'include', headers: { Accept: 'application/json' } });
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
    <div className="p-3">
      <div className="mb-2 flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={() => router.back()} aria-label="Back">
          <ArrowLeft />
        </Button>
        <div className="flex-1">
          <h1 className="text-xl font-semibold text-gray-900">API catalogue</h1>
          <p className="text-sm text-gray-500 mt-1">
            Every route this server serves, read from its code, with who may call it.
          </p>
        </div>
        {data?.swaggerAvailable && (
          <a
            href={SWAGGER_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: 'outline' })}
          >
            <ExternalLink />
            Swagger UI
          </a>
        )}
      </div>

      {error && <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {!data && !error && <p className="text-sm text-gray-500">Loading routes…</p>}

      {data && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-2">
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <p className="text-sm text-gray-600">Routes</p>
              <p className="text-xl font-semibold text-gray-900">{(data.total ?? 0).toLocaleString()}</p>
            </div>
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <p className="text-sm text-gray-600">Called on this server since {dateTimeText(data.usageSince)}</p>
              <p className="text-xl font-semibold text-gray-900">{used.toLocaleString()}</p>
            </div>
            <div className="bg-white rounded-lg border border-gray-200 p-3 text-sm text-gray-700">
              <p className="font-medium text-gray-900 mb-1">Authentication</p>
              <p>
                Sign in with <span className="font-mono">POST /api/v1/auth/login</span>. The browser keeps an HttpOnly
                cookie; other clients send <span className="font-mono">Authorization: Bearer &lt;access token&gt;</span>.
                Browser requests that change data are accepted only from the app&apos;s own origin.
              </p>
            </div>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3 flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search path, summary or area"
                className="h-8 w-full pl-9 rounded border border-gray-300 px-2 text-sm"
              />
            </div>
            <select value={tag} onChange={(e) => setTag(e.target.value)} className="h-8 rounded border border-gray-300 px-2 text-sm" aria-label="Area">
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
              className="h-8 rounded border border-gray-300 px-2 text-sm"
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

          <div className="bg-white rounded-lg border border-gray-200 overflow-x-auto">
            <DataGrid search={false}>
              <thead>
                <tr className="text-gray-500">
                  <th>Route</th>
                  <th>Area</th>
                  <th>Who may call</th>
                  <th className="text-right">Requests</th>
                  <th className="text-right">Avg ms</th>
                  <th className="text-right">5xx</th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, shown).map((r) => {
                  const k = keyOf(r);
                  const t = tries[k];
                  return (
                    <React.Fragment key={k}>
                      <tr className="cursor-pointer" onClick={() => setOpen(open === k ? null : k)}>
                        <td>
                          <div className="flex items-center gap-2">
                            <span className={`px-2 py-0.5 rounded border text-xs font-semibold ${METHOD_CLS[r.method] ?? 'bg-gray-50 text-gray-700 border-gray-200'}`}>
                              {r.method}
                            </span>
                            <span className="font-mono text-gray-900 break-all">{r.path}</span>
                          </div>
                          {r.summary && <p className="text-xs text-gray-500 mt-0.5">{r.summary}</p>}
                        </td>
                        <td className="text-gray-700">{r.tag}</td>
                        <td>
                          <AccessLabel access={r.access} />
                        </td>
                        <td className="text-right tabular-nums">{(r.requests ?? 0).toLocaleString()}</td>
                        <td className="text-right tabular-nums">{r.avgMs ?? '-'}</td>
                        <td className="text-right tabular-nums">{r.errors5xx}</td>
                      </tr>
                      {open === k && (
                        <tr className="bg-gray-50">
                          <td colSpan={6}>
                            <div className="flex flex-wrap items-center gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => copy(keyOf(r), fullUrl(r.path))}
                              >
                                {copied === keyOf(r) ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                Copy URL
                              </Button>
                              {canTry(r) ? (
                                <Button
                                  size="sm"
                                  onClick={() => void tryRoute(r)}
                                  disabled={t?.busy}
                                >
                                  <Play />
                                  {t?.busy ? 'Sending…' : 'Send with my session'}
                                </Button>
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
            </DataGrid>
            {filtered.length > shown && (
              <div className="p-3 text-center">
                <Button variant="outline" onClick={() => setShown((n) => n + PAGE)}>
                  Show {Math.min(PAGE, filtered.length - shown)} more
                </Button>
              </div>
            )}
            {!filtered.length && <p className="p-3 text-center text-sm text-gray-500">No route matches these filters.</p>}
          </div>
        </>
      )}
    </div>
  );
}
