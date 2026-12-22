'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Bell, CheckCircle2, Download, RotateCcw, Save, Search, Settings, ShieldAlert } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import {
  AlertRuleDto,
  AlertRuleUpdate,
  ItAdminService,
  SecurityAlertDto,
  SecurityAlertSummary,
} from '@/services/it-admin.service';

const SEVERITIES = ['low', 'medium', 'high', 'critical'] as const;

const severityClass: Record<string, string> = {
  critical: 'bg-red-100 text-red-700 border-red-200',
  high: 'bg-orange-100 text-orange-700 border-orange-200',
  medium: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  low: 'bg-blue-100 text-blue-700 border-blue-200',
};

const statusClass: Record<string, string> = {
  new: 'bg-red-50 text-red-700',
  investigating: 'bg-yellow-50 text-yellow-800',
  resolved: 'bg-green-50 text-green-700',
  dismissed: 'bg-gray-100 text-gray-600',
};

function when(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '-' : d.toLocaleString();
}

function message(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

type Banner = { type: 'success' | 'error'; text: string } | null;

export default function SecurityAlertsPage() {
  const [tab, setTab] = useState<'alerts' | 'rules'>('alerts');
  const [banner, setBanner] = useState<Banner>(null);
  const [rules, setRules] = useState<AlertRuleDto[]>([]);

  const loadRules = useCallback(async () => {
    try {
      setRules(await ItAdminService.getAlertRules());
    } catch (e) {
      setBanner({ type: 'error', text: message(e, 'Could not load the alert rules') });
    }
  }, []);

  useEffect(() => {
    void loadRules();
  }, [loadRules]);

  return (
    <div className="p-6 max-w-[1600px]">
      <div className="flex items-center gap-3 mb-3">
        <div className="p-2 bg-red-100 rounded-lg">
          <Bell className="w-6 h-6 text-red-600" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Security Alerts</h1>
          <p className="text-gray-600 text-sm">
            Alerts are raised by the rules below from real sign-in, session and permission events, and sent to your
            company administrators.
          </p>
        </div>
      </div>

      {banner && (
        <div
          className={`mb-3 rounded-lg border px-4 py-2 text-sm ${
            banner.type === 'success' ? 'border-green-200 bg-green-50 text-green-700' : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {banner.text}
        </div>
      )}

      <div className="bg-white rounded-xl shadow-sm border border-gray-200">
        <div className="border-b border-gray-200 flex gap-2 px-6">
          {(
            [
              ['alerts', 'Alerts'],
              ['rules', 'Alert Rules'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`py-4 px-2 border-b-2 font-medium text-sm ${
                tab === key ? 'border-red-600 text-red-600' : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === 'alerts' ? (
          <AlertsTab rules={rules} onBanner={setBanner} />
        ) : (
          <RulesTab rules={rules} onSaved={(r) => setRules((all) => all.map((x) => (x.key === r.key ? r : x)))} onBanner={setBanner} />
        )}
      </div>
    </div>
  );
}

function AlertsTab({ rules, onBanner }: { rules: AlertRuleDto[]; onBanner: (b: Banner) => void }) {
  const [alerts, setAlerts] = useState<SecurityAlertDto[]>([]);
  const [summary, setSummary] = useState<SecurityAlertSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [severity, setSeverity] = useState('all');
  const [status, setStatus] = useState('open');
  const [rule, setRule] = useState('all');
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, sum] = await Promise.all([
        ItAdminService.getSecurityAlerts({
          severity,
          type: rule,
          status: status === 'open' ? undefined : status,
          limit: 500,
        }),
        ItAdminService.getSecurityAlertSummary(),
      ]);
      setAlerts(status === 'open' ? list.filter((a) => a.status === 'new' || a.status === 'investigating') : list);
      setSummary(sum);
    } catch (e) {
      onBanner({ type: 'error', text: message(e, 'Could not load security alerts') });
    } finally {
      setLoading(false);
    }
  }, [severity, status, rule, onBanner]);

  useEffect(() => {
    void load();
  }, [load]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return alerts;
    return alerts.filter((a) =>
      [a.title, a.description, a.userName, a.ipAddress, a.source].some((v) => (v ?? '').toLowerCase().includes(q)),
    );
  }, [alerts, search]);

  const replace = (updated: SecurityAlertDto) => setAlerts((all) => all.map((a) => (a.id === updated.id ? updated : a)));

  const exportCsv = () => {
    exportToCsv(
      'security-alerts',
      shown.map((a) => ({
        raised: a.createdAt,
        lastSeen: a.lastSeenAt ?? '',
        rule: a.source ?? a.type,
        severity: a.severity,
        status: a.status,
        title: a.title,
        user: a.userName ?? '',
        ipAddress: a.ipAddress ?? '',
        occurrences: a.occurrences,
        notes: a.actionTaken ?? '',
      })),
    );
  };

  const cards: Array<[string, number | undefined, string]> = [
    ['Open', summary?.open, 'text-orange-600'],
    ['Open critical', summary?.critical, 'text-red-600'],
    ['Open high', summary?.high, 'text-orange-700'],
    ['Raised in 24 h', summary?.last24h, 'text-gray-900'],
    ['Resolved in 30 days', summary?.resolved30d, 'text-green-600'],
  ];

  return (
    <div className="p-6">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mb-4">
        {cards.map(([label, value, cls]) => (
          <div key={label} className="rounded-lg border border-gray-200 p-3">
            <div className="text-xs text-gray-600">{label}</div>
            <div className={`text-2xl font-bold ${cls}`}>{value ?? '-'}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 mb-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, user, address..."
            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm"
          />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg text-sm">
          <option value="open">Open (new + investigating)</option>
          <option value="all">All statuses</option>
          <option value="new">New</option>
          <option value="investigating">Investigating</option>
          <option value="resolved">Resolved</option>
          <option value="dismissed">Dismissed</option>
        </select>
        <select value={severity} onChange={(e) => setSeverity(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg text-sm">
          <option value="all">All severities</option>
          {SEVERITIES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select value={rule} onChange={(e) => setRule(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg text-sm">
          <option value="all">All rules</option>
          {rules.map((r) => (
            <option key={r.key} value={r.key}>
              {r.name}
            </option>
          ))}
        </select>
        <button
          onClick={exportCsv}
          disabled={!shown.length}
          className="flex items-center gap-2 px-3 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50 disabled:opacity-50"
        >
          <Download className="w-4 h-4" /> Export CSV
        </button>
      </div>

      {loading ? (
        <p className="text-sm text-gray-500 py-6">Loading alerts...</p>
      ) : shown.length === 0 ? (
        <div className="text-center py-10 text-gray-500">
          <CheckCircle2 className="w-10 h-10 mx-auto mb-2 text-green-500" />
          <p className="text-sm">No alerts match. Alerts appear here when a rule detects something.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {shown.map((a) => (
            <AlertRow
              key={a.id}
              alert={a}
              open={openId === a.id}
              onToggle={() => setOpenId(openId === a.id ? null : a.id)}
              onChanged={(u) => {
                replace(u);
                onBanner({ type: 'success', text: `Alert marked ${u.status}` });
                void ItAdminService.getSecurityAlertSummary().then(setSummary).catch(() => undefined);
              }}
              onError={(text) => onBanner({ type: 'error', text })}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function AlertRow({
  alert,
  open,
  onToggle,
  onChanged,
  onError,
}: {
  alert: SecurityAlertDto;
  open: boolean;
  onToggle: () => void;
  onChanged: (a: SecurityAlertDto) => void;
  onError: (text: string) => void;
}) {
  const [closing, setClosing] = useState<'resolved' | 'dismissed' | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const isOpen = alert.status === 'new' || alert.status === 'investigating';

  const change = async (status: string, withNote?: string) => {
    setBusy(true);
    try {
      onChanged(await ItAdminService.setSecurityAlertStatus(alert.id, status, withNote));
      setClosing(null);
      setNote('');
    } catch (e) {
      onError(message(e, 'Could not change the alert'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="border border-gray-200 rounded-lg">
      <button onClick={onToggle} className="w-full text-left p-3 flex flex-wrap items-center gap-2 hover:bg-gray-50">
        <span className={`px-2 py-0.5 rounded border text-xs font-medium ${severityClass[alert.severity] ?? severityClass.low}`}>
          {alert.severity}
        </span>
        <span className={`px-2 py-0.5 rounded text-xs ${statusClass[alert.status] ?? ''}`}>{alert.status}</span>
        <span className="font-medium text-gray-900 flex-1 min-w-[200px]">{alert.title}</span>
        {alert.occurrences > 1 && <span className="text-xs text-gray-500">{alert.occurrences} times</span>}
        <span className="text-xs text-gray-500">{when(alert.lastSeenAt ?? alert.createdAt)}</span>
      </button>
      {open && (
        <div className="px-3 pb-3 border-t border-gray-100 text-sm">
          <p className="text-gray-700 mt-2">{alert.description}</p>
          <dl className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-3 text-xs">
            <div>
              <dt className="text-gray-500">Rule</dt>
              <dd>{alert.source ?? alert.type}</dd>
            </div>
            <div>
              <dt className="text-gray-500">User</dt>
              <dd>{alert.userName || '-'}</dd>
            </div>
            <div>
              <dt className="text-gray-500">Address</dt>
              <dd>{alert.ipAddress || '-'}</dd>
            </div>
            <div>
              <dt className="text-gray-500">First raised</dt>
              <dd>{when(alert.createdAt)}</dd>
            </div>
            {alert.assignedTo && (
              <div>
                <dt className="text-gray-500">Investigated by</dt>
                <dd>{alert.assignedTo}</dd>
              </div>
            )}
            {alert.resolvedBy && (
              <div>
                <dt className="text-gray-500">Closed by</dt>
                <dd>
                  {alert.resolvedBy}, {when(alert.resolvedAt)}
                </dd>
              </div>
            )}
          </dl>
          {alert.actionTaken && (
            <pre className="mt-3 whitespace-pre-wrap text-xs bg-gray-50 rounded p-2 text-gray-700">{alert.actionTaken}</pre>
          )}

          {closing ? (
            <div className="mt-3 space-y-2">
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                placeholder={closing === 'resolved' ? 'What was done (password reset, user confirmed...)' : 'Why this is not a problem'}
                className="w-full border border-gray-300 rounded-lg p-2 text-sm"
              />
              <div className="flex gap-2">
                <button
                  onClick={() => change(closing, note)}
                  disabled={busy || !note.trim()}
                  className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-sm disabled:opacity-50"
                >
                  {closing === 'resolved' ? 'Resolve' : 'Dismiss'}
                </button>
                <button onClick={() => setClosing(null)} className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm">
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-3 flex gap-2">
              {alert.status === 'new' && (
                <button
                  onClick={() => change('investigating')}
                  disabled={busy}
                  className="px-3 py-1.5 border border-yellow-300 text-yellow-800 rounded-lg text-sm hover:bg-yellow-50"
                >
                  Investigate
                </button>
              )}
              {isOpen && (
                <>
                  <button
                    onClick={() => setClosing('resolved')}
                    className="px-3 py-1.5 border border-green-300 text-green-700 rounded-lg text-sm hover:bg-green-50"
                  >
                    Resolve...
                  </button>
                  <button
                    onClick={() => setClosing('dismissed')}
                    className="px-3 py-1.5 border border-gray-300 text-gray-700 rounded-lg text-sm hover:bg-gray-50"
                  >
                    Dismiss...
                  </button>
                </>
              )}
              {!isOpen && (
                <button
                  onClick={() => change('investigating')}
                  disabled={busy}
                  className="px-3 py-1.5 border border-gray-300 text-gray-700 rounded-lg text-sm hover:bg-gray-50"
                >
                  Reopen
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function RulesTab({
  rules,
  onSaved,
  onBanner,
}: {
  rules: AlertRuleDto[];
  onSaved: (r: AlertRuleDto) => void;
  onBanner: (b: Banner) => void;
}) {
  const categories = [...new Set(rules.map((r) => r.category))];
  if (!rules.length) return <p className="p-6 text-sm text-gray-500">Loading rules...</p>;
  return (
    <div className="p-6 space-y-5">
      <p className="text-sm text-gray-600 flex items-start gap-2">
        <Settings className="w-4 h-4 mt-0.5 text-gray-500" />
        Each rule watches real events. You can switch a rule off, change its severity and limits, and choose who is told.
        &quot;Company administrators&quot; are the active users holding the ADMIN role.
      </p>
      {categories.map((cat) => (
        <div key={cat}>
          <h3 className="text-sm font-semibold text-gray-700 mb-2">{cat}</h3>
          <div className="space-y-2">
            {rules
              .filter((r) => r.category === cat)
              .map((r) => (
                <RuleCard key={r.key} rule={r} onSaved={onSaved} onBanner={onBanner} />
              ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function RuleCard({ rule, onSaved, onBanner }: { rule: AlertRuleDto; onSaved: (r: AlertRuleDto) => void; onBanner: (b: Banner) => void }) {
  const [draft, setDraft] = useState<AlertRuleUpdate>({});
  const [emails, setEmails] = useState((rule.notifyEmails ?? []).join(', '));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setDraft({});
    setEmails((rule.notifyEmails ?? []).join(', '));
  }, [rule]);

  const value = <K extends keyof AlertRuleUpdate>(k: K) => (draft[k] !== undefined ? draft[k] : rule[k]) as AlertRuleDto[K];
  const emailList = emails
    .split(/[,;\s]+/)
    .map((e) => e.trim())
    .filter(Boolean);
  const dirty = Object.keys(draft).length > 0 || emailList.join(',') !== (rule.notifyEmails ?? []).join(',');

  const save = async (patch: AlertRuleUpdate) => {
    setBusy(true);
    try {
      const saved = await ItAdminService.updateAlertRule(rule.key, patch);
      onSaved(saved);
      onBanner({ type: 'success', text: `"${saved.name}" saved` });
    } catch (e) {
      onBanner({ type: 'error', text: message(e, 'Could not save the rule') });
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    setBusy(true);
    try {
      const saved = await ItAdminService.resetAlertRule(rule.key);
      onSaved(saved);
      onBanner({ type: 'success', text: `"${saved.name}" is back to its defaults` });
    } catch (e) {
      onBanner({ type: 'error', text: message(e, 'Could not reset the rule') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`border rounded-lg p-4 ${rule.enabled ? 'border-gray-200' : 'border-gray-200 bg-gray-50'}`}>
      <div className="flex flex-wrap items-start gap-3">
        <ShieldAlert className={`w-5 h-5 mt-0.5 ${rule.enabled ? 'text-red-600' : 'text-gray-400'}`} />
        <div className="flex-1 min-w-[240px]">
          <div className="font-medium text-gray-900">{rule.name}</div>
          <div className="text-sm text-gray-600">{rule.description}</div>
          <div className="text-xs text-gray-500 mt-1">
            {rule.alertsLast30Days} alert{rule.alertsLast30Days === 1 ? '' : 's'} in 30 days
            {rule.lastAlertAt ? `, last ${when(rule.lastAlertAt)}` : ''}
            {rule.customised ? ' · changed from the defaults' : ''}
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={rule.enabled} disabled={busy} onChange={(e) => save({ enabled: e.target.checked })} />
          {rule.enabled ? 'On' : 'Off'}
        </label>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mt-3 text-sm">
        <label className="block">
          <span className="text-xs text-gray-500">Severity</span>
          <select
            value={value('severity') as string}
            onChange={(e) => setDraft({ ...draft, severity: e.target.value })}
            className="w-full mt-1 px-2 py-1.5 border border-gray-300 rounded-lg"
          >
            {SEVERITIES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        {rule.counted ? (
          <>
            <label className="block">
              <span className="text-xs text-gray-500">
                Threshold ({rule.thresholdRange?.min}-{rule.thresholdRange?.max})
              </span>
              <input
                type="number"
                min={rule.thresholdRange?.min}
                max={rule.thresholdRange?.max}
                value={value('threshold') ?? ''}
                onChange={(e) => setDraft({ ...draft, threshold: Number(e.target.value) })}
                className="w-full mt-1 px-2 py-1.5 border border-gray-300 rounded-lg"
              />
            </label>
            <label className="block">
              <span className="text-xs text-gray-500">Within (minutes)</span>
              <input
                type="number"
                min={1}
                max={1440}
                value={value('windowMinutes') ?? ''}
                onChange={(e) => setDraft({ ...draft, windowMinutes: Number(e.target.value) })}
                className="w-full mt-1 px-2 py-1.5 border border-gray-300 rounded-lg"
              />
            </label>
          </>
        ) : (
          <div className="md:col-span-2 text-xs text-gray-500 self-end pb-2">Fires on every occurrence.</div>
        )}
        <div className="space-y-1">
          <span className="text-xs text-gray-500">Tell</span>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={value('notifyAdmins') as boolean}
              onChange={(e) => setDraft({ ...draft, notifyAdmins: e.target.checked })}
            />
            Company administrators (email)
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={value('notifyInApp') as boolean}
              onChange={(e) => setDraft({ ...draft, notifyInApp: e.target.checked })}
            />
            In-app notification to them
          </label>
        </div>
      </div>
      <label className="block mt-3 text-sm">
        <span className="text-xs text-gray-500">Also email (comma separated)</span>
        <input
          value={emails}
          onChange={(e) => setEmails(e.target.value)}
          placeholder="security@yourcompany.com"
          className="w-full mt-1 px-2 py-1.5 border border-gray-300 rounded-lg"
        />
      </label>
      <div className="flex gap-2 mt-3">
        <button
          onClick={() => save({ ...draft, notifyEmails: emailList })}
          disabled={busy || !dirty}
          className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 text-white rounded-lg text-sm disabled:opacity-50"
        >
          <Save className="w-4 h-4" /> Save
        </button>
        {rule.customised && (
          <button
            onClick={reset}
            disabled={busy}
            className="flex items-center gap-1 px-3 py-1.5 border border-gray-300 rounded-lg text-sm hover:bg-gray-50"
          >
            <RotateCcw className="w-4 h-4" /> Reset to defaults
          </button>
        )}
        {!rule.enabled && (
          <span className="flex items-center gap-1 text-xs text-gray-500">
            <AlertTriangle className="w-3 h-3" /> This rule is off: nothing it watches raises an alert.
          </span>
        )}
      </div>
    </div>
  );
}
