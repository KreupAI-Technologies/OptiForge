'use client';

import { dateTimeText } from '@/lib/date-text';
import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Plus, Webhook, Trash2, Edit, Send, KeyRound, ListChecks, RefreshCw, Copy } from 'lucide-react';
import {
    ItAdminService,
    type WebhookDeliveryDto,
    type WebhookEndpointDto,
} from '@/services/it-admin.service';
import { RecordFormDialog, errorMessage, type FieldDef } from '@/components/logistics/RecordDialogs';

/**
 * Outgoing webhooks. The server posts each subscribed business event to the
 * endpoint as JSON, signed with the endpoint's secret
 * (X-OptiForge-Signature: t=<unix>,v1=<HMAC-SHA256 of "t.body">), and retries
 * failed calls with backoff. The secret is shown only when it is created or
 * rotated.
 */

const fmt = (v?: string | null) => (v ? dateTimeText(v) : '—');

const successRate = (w: WebhookEndpointDto) => {
    const ok = Number(w.successCount ?? 0);
    const total = ok + Number(w.failureCount ?? 0);
    return total ? `${Math.round((ok / total) * 1000) / 10}%` : '—';
};

const DELIVERY_TONE: Record<string, string> = {
    delivered: 'bg-green-100 text-green-700',
    pending: 'bg-yellow-100 text-yellow-800',
    failed: 'bg-red-100 text-red-700',
};

export default function WebhooksPage() {
    const router = useRouter();
    const [webhooks, setWebhooks] = useState<WebhookEndpointDto[]>([]);
    const [eventTypes, setEventTypes] = useState<string[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [showAdd, setShowAdd] = useState(false);
    const [editing, setEditing] = useState<WebhookEndpointDto | null>(null);
    const [revealed, setRevealed] = useState<{ name: string; secret: string } | null>(null);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [openLog, setOpenLog] = useState<string | null>(null);
    const [deliveries, setDeliveries] = useState<WebhookDeliveryDto[]>([]);

    const load = useCallback(async () => {
        setIsLoading(true);
        setLoadError(null);
        try {
            const [rows, types] = await Promise.all([
                ItAdminService.getWebhookEndpoints(),
                ItAdminService.getWebhookEventTypes(),
            ]);
            setWebhooks(Array.isArray(rows) ? rows : []);
            setEventTypes((Array.isArray(types) ? types : []).map((t) => t.value));
        } catch (err) {
            setLoadError(errorMessage(err));
            setWebhooks([]);
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const loadDeliveries = useCallback(async (id: string) => {
        try {
            setDeliveries(await ItAdminService.getWebhookDeliveries(id));
        } catch (err) {
            setActionError(errorMessage(err));
        }
    }, []);

    const upsert = (w: WebhookEndpointDto) =>
        setWebhooks((prev) => (prev.some((x) => x.id === w.id) ? prev.map((x) => (x.id === w.id ? w : x)) : [w, ...prev]));

    const run = async (id: string, fn: () => Promise<void>) => {
        setBusyId(id);
        setActionError(null);
        setNotice(null);
        try {
            await fn();
        } catch (err) {
            setActionError(errorMessage(err));
        } finally {
            setBusyId(null);
        }
    };

    const fields: FieldDef[] = [
        { name: 'name', label: 'Name', required: true },
        { name: 'url', label: 'Endpoint URL (https)', required: true, wide: true, placeholder: 'https://example.com/hooks/erp' },
        {
            name: 'events',
            label: `Events, comma separated (* = all): ${eventTypes.filter((e) => e !== '*').join(', ')}`,
            required: true,
            wide: true,
        },
    ];

    const saveWebhook = async (v: Record<string, unknown>, existing?: WebhookEndpointDto) => {
        const data = {
            name: String(v.name ?? '').trim(),
            url: String(v.url ?? '').trim(),
            events: String(v.events ?? '')
                .split(',')
                .map((e) => e.trim())
                .filter(Boolean),
        };
        if (existing) {
            upsert(await ItAdminService.updateWebhookEndpoint(existing.id, data));
        } else {
            const created = await ItAdminService.createWebhookEndpoint({ ...data, status: 'active' });
            const { secret, ...rest } = created;
            upsert(rest as WebhookEndpointDto);
            if (secret) setRevealed({ name: created.name, secret });
        }
    };

    const handleDelete = (id: string) =>
        run(id, async () => {
            if (!window.confirm('Delete this webhook and its delivery history?')) return;
            await ItAdminService.deleteWebhookEndpoint(id);
            setWebhooks((prev) => prev.filter((w) => w.id !== id));
            if (openLog === id) setOpenLog(null);
        });

    const handleToggle = (w: WebhookEndpointDto) =>
        run(w.id, async () => {
            upsert(await ItAdminService.updateWebhookEndpoint(w.id, { status: w.status === 'active' ? 'inactive' : 'active' }));
        });

    const handleTest = (w: WebhookEndpointDto) =>
        run(w.id, async () => {
            const d = await ItAdminService.testWebhookEndpoint(w.id);
            if (d.status === 'delivered') setNotice(`Test delivered to ${w.name} (HTTP ${d.responseStatus}).`);
            else setActionError(`Test to ${w.name} failed: ${d.lastError ?? 'no answer'}`);
            if (openLog === w.id) await loadDeliveries(w.id);
        });

    const handleRotate = (w: WebhookEndpointDto) =>
        run(w.id, async () => {
            if (!window.confirm(`Generate a new signing secret for ${w.name}? The current secret stops working immediately.`)) return;
            const rotated = await ItAdminService.rotateWebhookSecret(w.id);
            const { secret, ...rest } = rotated;
            upsert(rest as WebhookEndpointDto);
            if (secret) setRevealed({ name: rotated.name, secret });
        });

    const toggleLog = async (id: string) => {
        if (openLog === id) {
            setOpenLog(null);
            return;
        }
        setOpenLog(id);
        setDeliveries([]);
        await loadDeliveries(id);
    };

    const handleRetry = (endpointId: string, d: WebhookDeliveryDto) =>
        run(endpointId, async () => {
            await ItAdminService.retryWebhookDelivery(d.id);
            setNotice('Delivery queued for another attempt.');
            await loadDeliveries(endpointId);
        });

    return (
        <div className="min-h-screen bg-gray-50 px-3 py-2 w-full max-w-full">
            {loadError && (
                <div className="mb-3 rounded-lg bg-red-50 border border-red-200 px-4 py-2 text-sm text-red-700">{loadError}</div>
            )}
            {isLoading && (
                <div className="mb-3 rounded-lg bg-blue-50 border border-blue-200 px-4 py-2 text-sm text-blue-700">Loading webhooks...</div>
            )}
            {actionError && (
                <div className="mb-3 rounded-lg bg-red-50 border border-red-200 px-4 py-2 text-sm text-red-700">{actionError}</div>
            )}
            {notice && (
                <div className="mb-3 rounded-lg bg-green-50 border border-green-200 px-4 py-2 text-sm text-green-700">{notice}</div>
            )}
            {revealed && (
                <div className="mb-3 rounded-lg bg-amber-50 border border-amber-300 px-4 py-3 text-sm text-amber-900">
                    <p className="font-semibold">Signing secret for {revealed.name}</p>
                    <p className="mt-1">Copy it now and store it with the receiving system. It is not shown again.</p>
                    <div className="mt-2 flex items-center gap-2">
                        <code className="px-2 py-1 bg-white border border-amber-200 rounded font-mono break-all">{revealed.secret}</code>
                        <button
                            onClick={() => navigator.clipboard?.writeText(revealed.secret)}
                            className="p-2 text-amber-800 hover:bg-amber-100 rounded-lg"
                            title="Copy"
                        >
                            <Copy className="w-4 h-4" />
                        </button>
                        <button onClick={() => setRevealed(null)} className="ml-auto text-xs underline">
                            I have stored it
                        </button>
                    </div>
                </div>
            )}

            <div className="mb-3 flex items-center gap-2">
                <button onClick={() => router.back()} className="p-2 hover:bg-gray-100 rounded-lg">
                    <ArrowLeft className="w-5 h-5 text-gray-600" />
                </button>
                <div className="flex-1">
                    <h1 className="text-2xl font-bold text-gray-900">Webhooks</h1>
                    <p className="text-sm text-gray-500 mt-1">Send business events to other systems as they happen</p>
                </div>
                <button onClick={load} className="p-2.5 border border-gray-300 rounded-lg hover:bg-gray-50" title="Refresh">
                    <RefreshCw className="w-4 h-4" />
                </button>
                <button
                    onClick={() => setShowAdd(true)}
                    className="px-6 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium flex items-center gap-2"
                >
                    <Plus className="w-4 h-4" />
                    Add Webhook
                </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                <div className="lg:col-span-2 space-y-2">
                    {!isLoading && webhooks.length === 0 && (
                        <div className="bg-white rounded-xl border border-gray-200 p-6 text-center text-sm text-gray-500">
                            No webhooks yet. Add one to send events such as purchase_order.created to another system.
                        </div>
                    )}
                    {webhooks.map((w) => (
                        <div key={w.id} className="bg-white rounded-xl border border-gray-200 p-3">
                            <div className="flex items-start justify-between mb-2">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="p-2 rounded-lg bg-blue-50">
                                        <Webhook className="w-6 h-6 text-blue-600" />
                                    </div>
                                    <div className="min-w-0">
                                        <h3 className="text-lg font-bold text-gray-900">{w.name}</h3>
                                        <p className="text-sm text-gray-500 font-mono truncate max-w-md">{w.url}</p>
                                    </div>
                                </div>
                                <button
                                    onClick={() => handleToggle(w)}
                                    disabled={busyId === w.id}
                                    title={w.status === 'active' ? 'Pause deliveries' : 'Resume deliveries'}
                                    className={`px-3 py-1 rounded-full text-xs font-medium border ${
                                        w.status === 'active'
                                            ? 'bg-green-100 text-green-700 border-green-300'
                                            : 'bg-gray-100 text-gray-700 border-gray-300'
                                    }`}
                                >
                                    {(w.status ?? '').toUpperCase()}
                                </button>
                            </div>

                            <div className="flex flex-wrap gap-1 mb-2">
                                {(w.events ?? []).map((e) => (
                                    <span key={e} className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded text-xs font-mono">
                                        {e === '*' ? 'all events' : e}
                                    </span>
                                ))}
                            </div>

                            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm">
                                <div>
                                    <p className="text-gray-500 text-xs">Success rate</p>
                                    <p className="font-bold text-gray-900">{successRate(w)}</p>
                                </div>
                                <div>
                                    <p className="text-gray-500 text-xs">Failed attempts</p>
                                    <p className="font-bold text-gray-900">{w.failureCount ?? 0}</p>
                                </div>
                                <div>
                                    <p className="text-gray-500 text-xs">Last call</p>
                                    <p className="text-gray-900">{fmt(w.lastTriggered)}</p>
                                </div>
                                <div>
                                    <p className="text-gray-500 text-xs">Secret</p>
                                    <p className="font-mono text-gray-900">{w.secretHint ?? '—'}</p>
                                </div>
                            </div>

                            <div className="flex flex-wrap justify-end gap-2 mt-2">
                                <button onClick={() => handleTest(w)} disabled={busyId === w.id} className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-1">
                                    <Send className="w-4 h-4" /> Send test
                                </button>
                                <button onClick={() => toggleLog(w.id)} className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-1">
                                    <ListChecks className="w-4 h-4" /> {openLog === w.id ? 'Hide deliveries' : 'Deliveries'}
                                </button>
                                <button onClick={() => handleRotate(w)} disabled={busyId === w.id} className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-1">
                                    <KeyRound className="w-4 h-4" /> New secret
                                </button>
                                <button onClick={() => setEditing(w)} className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg" title="Edit">
                                    <Edit className="w-4 h-4" />
                                </button>
                                <button onClick={() => handleDelete(w.id)} disabled={busyId === w.id} className="p-2 text-red-600 hover:bg-red-50 rounded-lg" title="Delete">
                                    <Trash2 className="w-4 h-4" />
                                </button>
                            </div>

                            {openLog === w.id && (
                                <div className="mt-3 border-t border-gray-100 pt-2 overflow-x-auto">
                                    {deliveries.length === 0 ? (
                                        <p className="text-sm text-gray-500">No deliveries yet.</p>
                                    ) : (
                                        <table className="w-full text-sm">
                                            <thead>
                                                <tr className="text-left text-xs text-gray-500">
                                                    <th className="py-1 pr-2">When</th>
                                                    <th className="py-1 pr-2">Event</th>
                                                    <th className="py-1 pr-2">Status</th>
                                                    <th className="py-1 pr-2">Attempts</th>
                                                    <th className="py-1 pr-2">Answer</th>
                                                    <th />
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {deliveries.map((d) => (
                                                    <tr key={d.id} className="border-t border-gray-50 align-top">
                                                        <td className="py-1 pr-2 whitespace-nowrap">{fmt(d.createdAt)}</td>
                                                        <td className="py-1 pr-2 font-mono">{d.eventType}</td>
                                                        <td className="py-1 pr-2">
                                                            <span className={`px-2 py-0.5 rounded text-xs ${DELIVERY_TONE[d.status] ?? ''}`}>{d.status}</span>
                                                            {d.status === 'pending' && d.attempts > 0 && (
                                                                <span className="block text-xs text-gray-500">next try {fmt(d.nextAttemptAt)}</span>
                                                            )}
                                                        </td>
                                                        <td className="py-1 pr-2">{d.attempts}</td>
                                                        <td className="py-1 pr-2 text-gray-600">
                                                            {d.responseStatus ? `HTTP ${d.responseStatus}` : ''}
                                                            {d.lastError ? <span className="block text-xs text-red-600">{d.lastError}</span> : null}
                                                        </td>
                                                        <td className="py-1 text-right">
                                                            {d.status === 'failed' && d.eventType !== 'webhook.test' && (
                                                                <button onClick={() => handleRetry(w.id, d)} disabled={busyId === w.id} className="text-xs text-blue-600 hover:underline">
                                                                    Retry
                                                                </button>
                                                            )}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    )}
                                </div>
                            )}
                        </div>
                    ))}
                </div>

                <div className="space-y-3">
                    <div className="bg-white rounded-xl border border-gray-200 p-3 text-sm text-gray-600 space-y-2">
                        <h2 className="text-lg font-bold text-gray-900">How deliveries work</h2>
                        <p>Each event is POSTed as JSON: <code className="font-mono text-xs">{'{ id, type, createdAt, data }'}</code>.</p>
                        <p>
                            The <code className="font-mono text-xs">X-OptiForge-Signature</code> header is{' '}
                            <code className="font-mono text-xs">t=&lt;unix time&gt;,v1=&lt;hex&gt;</code>, where v1 is the HMAC-SHA256 of{' '}
                            <code className="font-mono text-xs">&lt;t&gt;.&lt;body&gt;</code> with the endpoint&apos;s secret. Reject old timestamps to stop replays.
                        </p>
                        <p>Any answer other than 2xx is retried after 1, 5 and 25 minutes, about 2 hours and about 10 hours, then marked failed. Failed deliveries can be retried here.</p>
                        <p>Endpoints must use https and a public address.</p>
                    </div>
                </div>
            </div>

            {showAdd && (
                <RecordFormDialog
                    title="Add webhook"
                    subtitle="A signing secret is generated and shown once after saving"
                    fields={fields}
                    initial={{ events: 'purchase_order.created' }}
                    submitLabel="Add"
                    onSubmit={(v) => saveWebhook(v)}
                    onClose={() => setShowAdd(false)}
                />
            )}
            {editing && (
                <RecordFormDialog
                    title={`Edit ${editing.name}`}
                    fields={fields}
                    initial={{ name: editing.name, url: editing.url, events: (editing.events ?? []).join(', ') }}
                    onSubmit={(v) => saveWebhook(v, editing)}
                    onClose={() => setEditing(null)}
                />
            )}
        </div>
    );
}
