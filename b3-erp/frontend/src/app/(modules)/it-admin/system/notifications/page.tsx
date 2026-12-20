'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Pencil, Plus, Send } from 'lucide-react';
import {
  ItAdminService,
  type NotificationDeliveryDto,
  type NotificationRuleDto,
} from '@/services/it-admin.service';
import { StateBadge } from '@/components/it-admin/ConnectorState';
import { NotificationRuleForm } from '@/components/notifications/NotificationRuleForm';
import { eventLabel, testSummary } from '@/components/notifications/notification-rules';

const PERIODS = [7, 30, 90];
const BAR = '#257de0';

function typeLabel(type: string): string {
  return eventLabel(type || 'other');
}

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-3">
      <p className="text-sm text-gray-600">{label}</p>
      <p className="text-2xl font-bold text-gray-900">{value}</p>
      {note && <p className="text-xs text-gray-500 mt-0.5">{note}</p>}
    </div>
  );
}

export default function NotificationSettingsPage() {
  const router = useRouter();
  const [days, setDays] = useState(30);
  const [data, setData] = useState<NotificationDeliveryDto | null>(null);
  const [rules, setRules] = useState<NotificationRuleDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<NotificationRuleDto | null | 'new'>(null);
  const [tests, setTests] = useState<Record<string, string>>({});

  const loadRules = useCallback(async () => {
    const rows = await ItAdminService.getNotificationRules();
    setRules(Array.isArray(rows) ? rows : []);
  }, []);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [d] = await Promise.all([ItAdminService.getNotificationDelivery(days), loadRules()]);
      setData(d);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load notifications');
    }
  }, [days, loadRules]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggle = async (rule: NotificationRuleDto) => {
    try {
      const updated = await ItAdminService.toggleNotificationRule(rule.id, !rule.isActive);
      setRules((prev) => prev.map((r) => (r.id === rule.id ? { ...r, isActive: updated?.isActive ?? !rule.isActive } : r)));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update the rule');
    }
  };

  const test = async (rule: NotificationRuleDto) => {
    setTests((t) => ({ ...t, [rule.id]: 'Sending…' }));
    try {
      const report = await ItAdminService.testNotificationRule(rule.id);
      setTests((t) => ({ ...t, [rule.id]: testSummary(report) }));
    } catch (e) {
      setTests((t) => ({ ...t, [rule.id]: e instanceof Error ? e.message : 'Test failed' }));
    }
  };

  const s = data?.summary;
  const max = Math.max(1, ...(s?.byType.map((t) => t.count) ?? [1]));

  return (
    <div className="min-h-screen bg-gray-50 px-3 py-2 w-full max-w-full">
      <div className="mb-3 flex items-center gap-2">
        <button onClick={() => router.back()} className="p-2 hover:bg-gray-100 rounded-lg" aria-label="Back">
          <ArrowLeft className="w-5 h-5 text-gray-600" />
        </button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-gray-900">Notifications</h1>
          <p className="text-sm text-gray-500 mt-1">
            What this company&apos;s users were sent, the channels that can deliver, and the rules that decide who hears about what.
          </p>
        </div>
        <select
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
          aria-label="Period"
        >
          {PERIODS.map((p) => (
            <option key={p} value={p}>
              Last {p} days
            </option>
          ))}
        </select>
      </div>

      {error && <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>}
      {!data && !error && <p className="text-sm text-gray-500">Loading…</p>}

      {data && s && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-3">
            <Tile label="Notifications sent" value={s.total.toLocaleString()} />
            <Tile label="Still unread" value={s.unread.toLocaleString()} />
            <Tile label="Read" value={s.readRate === null ? '-' : `${s.readRate}%`} />
            <Tile
              label="Routing rules active"
              value={`${data.rules.active} of ${data.rules.total}`}
              note={`${data.rules.firedInPeriod} fired in this period`}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mb-3">
            <section className="bg-white rounded-xl border border-gray-200 p-3 lg:col-span-2">
              <h2 className="font-semibold text-gray-900 mb-2">Sent by type</h2>
              {s.byType.length === 0 ? (
                <p className="text-sm text-gray-500">Nothing was sent in this period.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-gray-500 border-b border-gray-200">
                      <th className="py-2 pr-3">Type</th>
                      <th className="py-2 pr-3 w-1/2">Sent</th>
                      <th className="py-2 pr-3 text-right">Unread</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.byType.map((t) => (
                      <tr key={t.type} className="border-b border-gray-100" title={`${typeLabel(t.type)}: ${t.count} sent, ${t.unread} unread`}>
                        <td className="py-2 pr-3 text-gray-900">{typeLabel(t.type)}</td>
                        <td className="py-2 pr-3">
                          <div className="flex items-center gap-2">
                            <div className="h-2 rounded-r" style={{ width: `${(t.count / max) * 100}%`, background: BAR, minWidth: 2 }} />
                            <span className="tabular-nums text-gray-900">{t.count.toLocaleString()}</span>
                          </div>
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums">{t.unread.toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {s.byPriority.length > 0 && (
                <p className="text-xs text-gray-500 mt-2">
                  By priority: {s.byPriority.map((p) => `${p.priority} ${p.count.toLocaleString()}`).join(' · ')}
                </p>
              )}
            </section>

            <section className="bg-white rounded-xl border border-gray-200 p-3">
              <h2 className="font-semibold text-gray-900 mb-2">Channels</h2>
              <ul className="space-y-3">
                <li className="text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-gray-900">In-app</span>
                    <StateBadge state="connected" />
                  </div>
                  <p className="text-xs text-gray-500">Always on: every notification lands in the bell.</p>
                </li>
                {data.channels.map((c) => (
                  <li key={c.key} className="text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-gray-900">{c.name}</span>
                      <StateBadge state={c.state} />
                    </div>
                    {c.problem && <p className="text-xs text-gray-700">{c.problem}</p>}
                  </li>
                ))}
              </ul>
              <Link href="/it-admin/system/integrations" className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-blue-700 hover:underline">
                Set up channels <ArrowRight className="w-4 h-4" />
              </Link>
              <p className="text-xs text-gray-500 mt-2">
                Each user can still turn off browser push, overall or per type, in their own notification preferences.
              </p>
            </section>
          </div>

          <section className="bg-white rounded-xl border border-gray-200 p-3">
            <div className="flex items-center justify-between mb-2">
              <div>
                <h2 className="font-semibold text-gray-900">Routing rules</h2>
                <p className="text-xs text-gray-500">When an event happens in this company, the rule sends it to the people or roles listed.</p>
              </div>
              <button
                onClick={() => setEditing('new')}
                className="px-3 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium flex items-center gap-1"
              >
                <Plus className="w-4 h-4" /> New rule
              </button>
            </div>

            {editing && (
              <div className="mb-3 border border-gray-200 rounded-lg p-3">
                <NotificationRuleForm
                  rule={editing === 'new' ? null : editing}
                  onCancel={() => setEditing(null)}
                  onSaved={() => {
                    setEditing(null);
                    void load();
                  }}
                />
              </div>
            )}

            {rules.length === 0 ? (
              <p className="text-sm text-gray-500">No rules yet.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-gray-500 border-b border-gray-200">
                    <th className="py-2 pr-3">Rule</th>
                    <th className="py-2 pr-3">Event</th>
                    <th className="py-2 pr-3">Channel</th>
                    <th className="py-2 pr-3">Recipients</th>
                    <th className="py-2 pr-3">Last fired</th>
                    <th className="py-2 pr-3">On</th>
                    <th className="py-2 pr-3" />
                  </tr>
                </thead>
                <tbody>
                  {rules.map((r) => (
                    <React.Fragment key={r.id}>
                      <tr className="border-b border-gray-100">
                        <td className="py-2 pr-3 font-medium text-gray-900">{r.name}</td>
                        <td className="py-2 pr-3 text-gray-700">{eventLabel(r.eventType)}</td>
                        <td className="py-2 pr-3 text-gray-700">{r.channel}</td>
                        <td className="py-2 pr-3 text-gray-700">{(r.recipients ?? []).join(', ') || '-'}</td>
                        <td className="py-2 pr-3 text-gray-700">
                          {r.lastFiredAt ? new Date(r.lastFiredAt).toLocaleString() : 'never'}
                          {r.fireCount ? ` (${r.fireCount}×)` : ''}
                        </td>
                        <td className="py-2 pr-3">
                          <label className="inline-flex items-center gap-1 text-xs text-gray-700">
                            <input type="checkbox" checked={r.isActive} onChange={() => void toggle(r)} />
                            {r.isActive ? 'On' : 'Off'}
                          </label>
                        </td>
                        <td className="py-2 pr-3 whitespace-nowrap">
                          <button onClick={() => void test(r)} className="p-1.5 hover:bg-gray-100 rounded" aria-label="Send a test" title="Send a test">
                            <Send className="w-4 h-4 text-gray-600" />
                          </button>
                          <button onClick={() => setEditing(r)} className="p-1.5 hover:bg-gray-100 rounded" aria-label="Edit rule" title="Edit">
                            <Pencil className="w-4 h-4 text-gray-600" />
                          </button>
                        </td>
                      </tr>
                      {tests[r.id] && (
                        <tr>
                          <td colSpan={7} className="pb-2 text-xs text-gray-600">
                            {tests[r.id]}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}
    </div>
  );
}
