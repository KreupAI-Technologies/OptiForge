'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Circle,
  Cloud,
  Factory,
  KeyRound,
  Mail,
  MessageSquare,
  BellRing,
  RefreshCw,
  Server,
  Webhook,
  XCircle,
} from 'lucide-react';
import {
  ItAdminService,
  type ConnectorState,
  type ConnectorStatusDto,
  type IntegrationStatusDto,
} from '@/services/it-admin.service';

const STATE: Record<ConnectorState, { label: string; cls: string; Icon: typeof CheckCircle2 }> = {
  connected: { label: 'Working', cls: 'bg-green-50 text-green-700 border-green-200', Icon: CheckCircle2 },
  attention: { label: 'Needs attention', cls: 'bg-yellow-50 text-yellow-800 border-yellow-200', Icon: AlertTriangle },
  off: { label: 'Switched off', cls: 'bg-gray-50 text-gray-700 border-gray-200', Icon: XCircle },
  not_set_up: { label: 'Not set up', cls: 'bg-gray-50 text-gray-500 border-gray-200', Icon: Circle },
};

const ICONS: Record<ConnectorStatusDto['key'], typeof Mail> = {
  email: Mail,
  sso: KeyRound,
  webhooks: Webhook,
  mes: Factory,
  storage: Cloud,
  sms: MessageSquare,
  push: BellRing,
};

/** State always shows an icon and a word, never colour alone. */
function StateBadge({ state }: { state: ConnectorState }) {
  const s = STATE[state] ?? STATE.not_set_up;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-xs font-medium ${s.cls}`}>
      <s.Icon className="w-3.5 h-3.5" />
      {s.label}
    </span>
  );
}

function when(iso: string | null): string {
  return iso ? new Date(iso).toLocaleString() : '-';
}

function ConnectorCard({ c }: { c: ConnectorStatusDto }) {
  const Icon = ICONS[c.key] ?? Server;
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4 flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <div className="p-2.5 bg-gray-50 rounded-lg">
          <Icon className="w-6 h-6 text-gray-700" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold text-gray-900">{c.name}</h3>
            <StateBadge state={c.state} />
          </div>
          <p className="text-sm text-gray-600">{c.purpose}</p>
        </div>
      </div>

      {c.problem && (
        <p className="text-sm text-gray-800 bg-yellow-50 border border-yellow-200 rounded-lg px-3 py-2">{c.problem}</p>
      )}

      {c.facts.length > 0 && (
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
          {c.facts.map((f) => (
            <React.Fragment key={f.label}>
              <dt className="text-gray-500">{f.label}</dt>
              <dd className="text-gray-900 break-words">{f.value}</dd>
            </React.Fragment>
          ))}
          {c.lastActivityAt && (
            <>
              <dt className="text-gray-500">Last activity</dt>
              <dd className="text-gray-900">{when(c.lastActivityAt)}</dd>
            </>
          )}
        </dl>
      )}

      <div className="mt-auto pt-1">
        {c.configureHref ? (
          <Link href={c.configureHref} className="inline-flex items-center gap-1 text-sm font-medium text-blue-700 hover:underline">
            {c.state === 'not_set_up' ? 'Set up' : 'Configure'}
            <ArrowRight className="w-4 h-4" />
          </Link>
        ) : (
          <p className="text-xs text-gray-500">
            Set on the server by a system administrator:{' '}
            <span className="font-mono">{(c.envVars ?? []).join(', ')}</span>
          </p>
        )}
      </div>
    </div>
  );
}

export default function IntegrationsPage() {
  const router = useRouter();
  const [data, setData] = useState<IntegrationStatusDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await ItAdminService.getIntegrationStatus());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load integrations');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const connectors = data?.connectors ?? [];
  const company = connectors.filter((c) => c.scope === 'company');
  const server = connectors.filter((c) => c.scope === 'server');
  const count = (s: ConnectorState) => connectors.filter((c) => c.state === s).length;

  return (
    <div className="min-h-screen bg-gray-50 px-3 py-2 w-full max-w-full">
      <div className="mb-3 flex items-center gap-2">
        <button onClick={() => router.back()} className="p-2 hover:bg-gray-100 rounded-lg" aria-label="Back">
          <ArrowLeft className="w-5 h-5 text-gray-600" />
        </button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-gray-900">Integrations</h1>
          <p className="text-sm text-gray-500 mt-1">
            The connections this system really makes, checked live.
            {data && <> Checked {when(data.generatedAt)}.</>}
          </p>
        </div>
        <button
          onClick={() => void load()}
          disabled={loading}
          className="px-4 py-2 border border-gray-300 bg-white rounded-lg hover:bg-gray-50 text-sm font-medium flex items-center gap-2 disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      {data && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-3">
          {(['connected', 'attention', 'off', 'not_set_up'] as ConnectorState[]).map((s) => (
            <div key={s} className="bg-white rounded-xl border border-gray-200 p-3">
              <StateBadge state={s} />
              <p className="text-2xl font-bold text-gray-900 mt-1">{count(s)}</p>
            </div>
          ))}
        </div>
      )}

      {loading && !data && <p className="text-sm text-gray-500">Checking connections…</p>}

      {company.length > 0 && (
        <section className="mb-4">
          <h2 className="text-lg font-semibold text-gray-900 mb-2">This company</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            {company.map((c) => (
              <ConnectorCard key={c.key} c={c} />
            ))}
          </div>
        </section>
      )}

      {server.length > 0 && (
        <section>
          <h2 className="text-lg font-semibold text-gray-900 mb-2">Server</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {server.map((c) => (
              <ConnectorCard key={c.key} c={c} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
