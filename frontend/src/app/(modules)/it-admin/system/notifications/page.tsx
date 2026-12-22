'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { ItAdminService, type NotificationDeliveryDto } from '@/services/it-admin.service';
import { StateBadge } from '@/components/it-admin/ConnectorState';
import { AutomationRulesPanel } from '@/components/workflow/AutomationRulesPanel';

const PERIODS = [7, 30, 90];
const BAR = '#257de0';

/** "purchase_order.created" -> "Purchase order created". */
function typeLabel(type: string): string {
  const text = (type || 'other').replace(/^workflow\./, '').replace(/[._-]+/g, ' ').trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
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
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await ItAdminService.getNotificationDelivery(days));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load notifications');
    }
  }, [days]);

  useEffect(() => {
    void load();
  }, [load]);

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
            <Tile label="Notifications sent" value={(s.total ?? 0).toLocaleString()} />
            <Tile label="Still unread" value={(s.unread ?? 0).toLocaleString()} />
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
              {(s.byType ?? []).length === 0 ? (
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
                    {(s.byType ?? []).map((t) => (
                      <tr key={t.type} className="border-b border-gray-100" title={`${typeLabel(t.type)}: ${t.count} sent, ${t.unread} unread`}>
                        <td className="py-2 pr-3 text-gray-900">{typeLabel(t.type)}</td>
                        <td className="py-2 pr-3">
                          <div className="flex items-center gap-2">
                            <div className="h-2 rounded-r" style={{ width: `${(t.count / max) * 100}%`, background: BAR, minWidth: 2 }} />
                            <span className="tabular-nums text-gray-900">{(t.count ?? 0).toLocaleString()}</span>
                          </div>
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums">{(t.unread ?? 0).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {(s.byPriority ?? []).length > 0 && (
                <p className="text-xs text-gray-500 mt-2">
                  By priority: {(s.byPriority ?? []).map((p) => `${p.priority} ${(p.count ?? 0).toLocaleString()}`).join(' · ')}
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
                {(data.channels ?? []).map((c) => (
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

          <AutomationRulesPanel title="Routing rules" />
        </>
      )}
    </div>
  );
}
