'use client';

import { dateTimeText } from '@/lib/date-text';
import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowLeft, CheckCircle, Lock, Mail, RefreshCw, Save, Send, Server, XCircle } from 'lucide-react';
import {
  EmailLogDto,
  EmailSettingsDto,
  EmailSettingsInput,
  EmailStatsDto,
  ItAdminService,
  SmtpSecurity,
} from '@/services/it-admin.service';

interface FormState {
  sendingEnabled: boolean;
  useOwnServer: boolean;
  host: string;
  port: number;
  security: SmtpSecurity;
  username: string;
  password: string;
  clearPassword: boolean;
  fromName: string;
  fromEmail: string;
  replyTo: string;
}

const SECURITY_OPTIONS: { value: SmtpSecurity; label: string; port: number }[] = [
  { value: 'starttls', label: 'STARTTLS (587)', port: 587 },
  { value: 'ssl', label: 'SSL/TLS (465)', port: 465 },
  { value: 'none', label: 'None (25, not recommended)', port: 25 },
];

const EMPTY_STATS: EmailStatsDto = { sent24h: 0, sentThisMonth: 0, failed: 0, skipped: 0, deliveryRate: 0 };

function toForm(s: EmailSettingsDto): FormState {
  return {
    sendingEnabled: s.sendingEnabled,
    useOwnServer: s.useOwnServer,
    host: s.host ?? '',
    port: s.port,
    security: s.security,
    username: s.username ?? '',
    password: '',
    clearPassword: false,
    fromName: s.fromName ?? '',
    fromEmail: s.fromEmail ?? '',
    replyTo: s.replyTo ?? '',
  };
}

function toInput(f: FormState): EmailSettingsInput {
  return {
    sendingEnabled: f.sendingEnabled,
    useOwnServer: f.useOwnServer,
    host: f.host || null,
    port: Number(f.port),
    security: f.security,
    username: f.username || null,
    ...(f.password ? { password: f.password } : {}),
    ...(f.clearPassword ? { clearPassword: true } : {}),
    fromName: f.fromName || null,
    fromEmail: f.fromEmail || null,
    replyTo: f.replyTo || null,
  };
}

const STATUS_STYLE: Record<EmailLogDto['status'], string> = {
  sent: 'bg-green-100 text-green-700',
  failed: 'bg-red-100 text-red-700',
  skipped: 'bg-gray-100 text-gray-600',
};

export default function EmailSettingsPage() {
  const router = useRouter();
  const [saved, setSaved] = useState<EmailSettingsDto | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [dirty, setDirty] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [testTo, setTestTo] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [stats, setStats] = useState<EmailStatsDto>(EMPTY_STATS);
  const [log, setLog] = useState<EmailLogDto[]>([]);
  const [logFilter, setLogFilter] = useState<'' | EmailLogDto['status']>('');

  const loadActivity = useCallback(async () => {
    try {
      const [s, l] = await Promise.all([
        ItAdminService.getEmailStats(),
        ItAdminService.getEmailLog({ status: logFilter || undefined, limit: 50 }),
      ]);
      setStats(s);
      setLog(l);
    } catch {
      // the settings load reports errors; activity simply stays empty
    }
  }, [logFilter]);

  useEffect(() => {
    ItAdminService.getEmailSettings()
      .then((s) => {
        setSaved(s);
        setForm(toForm(s));
      })
      .catch((e: Error) => setLoadError(e.message));
  }, []);

  useEffect(() => {
    void loadActivity();
  }, [loadActivity]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
    setDirty(true);
    setNotice(null);
  };

  const handleSave = async () => {
    if (!form) return;
    setSaving(true);
    try {
      const s = await ItAdminService.saveEmailSettings(toInput(form));
      setSaved(s);
      setForm(toForm(s));
      setDirty(false);
      setNotice({ ok: true, text: 'Email settings saved.' });
    } catch (e) {
      setNotice({ ok: false, text: (e as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    if (!form) return;
    setTesting(true);
    setTestResult(null);
    try {
      const res = await ItAdminService.sendTestEmail({ toAddress: testTo, settings: toInput(form) });
      setTestResult({ ok: res.success, text: res.message });
    } catch (e) {
      setTestResult({ ok: false, text: (e as Error).message });
    } finally {
      setTesting(false);
      void loadActivity();
    }
  };

  if (loadError) {
    return (
      <div className="min-h-screen bg-gray-50 px-3 py-2">
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 text-sm">
          Could not load email settings: {loadError}
        </div>
      </div>
    );
  }
  if (!form || !saved) {
    return <div className="min-h-screen bg-gray-50 px-3 py-2 text-sm text-gray-500">Loading email settings…</div>;
  }

  const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100';
  const label = 'block text-sm font-medium text-gray-700 mb-1';

  return (
    <div className="min-h-screen bg-gray-50 px-3 py-2">
      <div className="mb-3 flex items-center gap-2">
        <button onClick={() => router.back()} className="p-2 hover:bg-gray-100 rounded-lg" aria-label="Back">
          <ArrowLeft className="w-5 h-5 text-gray-600" />
        </button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-gray-900">Email Settings</h1>
          <p className="text-sm text-gray-500 mt-1">
            How this company&apos;s notifications, reminders and reports are emailed
          </p>
        </div>
        <button
          onClick={handleSave}
          disabled={!dirty || saving}
          className="px-5 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium flex items-center gap-2 disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving…' : 'Save Changes'}
        </button>
      </div>

      {notice && (
        <div
          className={`mb-3 rounded-lg p-3 text-sm border ${notice.ok ? 'bg-green-50 border-green-200 text-green-700' : 'bg-red-50 border-red-200 text-red-700'}`}
        >
          {notice.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="lg:col-span-2 space-y-3">
          <div className="bg-white rounded-xl border border-gray-200 p-3 space-y-3">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={form.sendingEnabled}
                onChange={(e) => set('sendingEnabled', e.target.checked)}
                className="mt-1 w-4 h-4"
              />
              <span>
                <span className="font-medium text-gray-900">Send emails</span>
                <span className="block text-sm text-gray-500">
                  When off, no email is sent for this company; each one is logged as skipped.
                </span>
              </span>
            </label>

            <div>
              <div className="flex items-center gap-2 mb-2">
                <Server className="w-5 h-5 text-blue-600" />
                <h2 className="text-lg font-bold text-gray-900">Mail server</h2>
              </div>
              <div className="space-y-2">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="radio"
                    name="server"
                    checked={!form.useOwnServer}
                    onChange={() => set('useOwnServer', false)}
                    className="mt-1 w-4 h-4"
                  />
                  <span>
                    <span className="font-medium text-gray-900">Platform mail server</span>
                    <span className="block text-sm text-gray-500">
                      {saved.platform.configured
                        ? `Sent from ${saved.platform.from}, with your company name and reply-to address.`
                        : 'No platform mail server is configured on this deployment (SMTP_HOST is not set).'}
                    </span>
                  </span>
                </label>
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="radio"
                    name="server"
                    checked={form.useOwnServer}
                    onChange={() => set('useOwnServer', true)}
                    className="mt-1 w-4 h-4"
                  />
                  <span>
                    <span className="font-medium text-gray-900">Our own SMTP server</span>
                    <span className="block text-sm text-gray-500">
                      Mail is sent from your address through your server. The host must be reachable from the internet.
                    </span>
                  </span>
                </label>
              </div>
            </div>

            {form.useOwnServer && (
              <div className="space-y-2 border-t border-gray-100 pt-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  <div className="md:col-span-2">
                    <label className={label}>SMTP host *</label>
                    <input value={form.host} onChange={(e) => set('host', e.target.value)} placeholder="smtp.example.com" className={input} />
                  </div>
                  <div>
                    <label className={label}>Port *</label>
                    <input
                      type="number"
                      value={form.port}
                      onChange={(e) => set('port', parseInt(e.target.value, 10) || 0)}
                      className={input}
                    />
                  </div>
                </div>
                <div>
                  <label className={label}>Encryption *</label>
                  <div className="flex flex-wrap gap-3">
                    {SECURITY_OPTIONS.map((o) => (
                      <label key={o.value} className="flex items-center gap-2 cursor-pointer text-sm text-gray-700">
                        <input
                          type="radio"
                          name="security"
                          checked={form.security === o.value}
                          onChange={() => {
                            set('security', o.value);
                            set('port', o.port);
                          }}
                          className="w-4 h-4"
                        />
                        {o.label}
                      </label>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  <div>
                    <label className={label}>Username</label>
                    <input value={form.username} onChange={(e) => set('username', e.target.value)} autoComplete="off" className={input} />
                  </div>
                  <div>
                    <label className={label}>
                      <Lock className="w-4 h-4 inline mr-1" />
                      Password
                    </label>
                    <input
                      type="password"
                      value={form.password}
                      onChange={(e) => {
                        set('password', e.target.value);
                        set('clearPassword', false);
                      }}
                      autoComplete="new-password"
                      placeholder={saved.hasPassword && !form.clearPassword ? 'Saved (leave blank to keep)' : ''}
                      className={input}
                    />
                    {saved.hasPassword && !form.password && (
                      <label className="mt-1 flex items-center gap-2 text-xs text-gray-600">
                        <input
                          type="checkbox"
                          checked={form.clearPassword}
                          onChange={(e) => set('clearPassword', e.target.checked)}
                        />
                        Remove the saved password
                      </label>
                    )}
                  </div>
                </div>
                <p className="text-xs text-gray-500">The password is stored encrypted and is never shown again.</p>
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-3">
            <div className="flex items-center gap-2 mb-2">
              <Mail className="w-5 h-5 text-green-600" />
              <h2 className="text-lg font-bold text-gray-900">Sender</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              <div>
                <label className={label}>From name</label>
                <input value={form.fromName} onChange={(e) => set('fromName', e.target.value)} placeholder="Your company" className={input} />
              </div>
              <div>
                <label className={label}>From email{form.useOwnServer ? ' *' : ''}</label>
                <input
                  type="email"
                  value={form.fromEmail}
                  onChange={(e) => set('fromEmail', e.target.value)}
                  placeholder="noreply@yourcompany.com"
                  className={input}
                />
              </div>
              <div>
                <label className={label}>Reply-to</label>
                <input
                  type="email"
                  value={form.replyTo}
                  onChange={(e) => set('replyTo', e.target.value)}
                  placeholder="support@yourcompany.com"
                  className={input}
                />
              </div>
            </div>
            {!form.useOwnServer && form.fromEmail && (
              <p className="mt-2 text-xs text-gray-500">
                On the platform server the sending address stays the platform&apos;s, so mail isn&apos;t marked as spoofed; replies go to{' '}
                {form.replyTo || form.fromEmail}.
              </p>
            )}
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-3">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-lg font-bold text-gray-900">Recent emails</h2>
              <div className="flex items-center gap-2">
                <select
                  value={logFilter}
                  onChange={(e) => setLogFilter(e.target.value as '' | EmailLogDto['status'])}
                  className="px-2 py-1 border border-gray-300 rounded-lg text-sm"
                >
                  <option value="">All</option>
                  <option value="sent">Sent</option>
                  <option value="failed">Failed</option>
                  <option value="skipped">Skipped</option>
                </select>
                <button onClick={() => void loadActivity()} className="p-1.5 hover:bg-gray-100 rounded-lg" aria-label="Refresh">
                  <RefreshCw className="w-4 h-4 text-gray-600" />
                </button>
              </div>
            </div>
            {log.length === 0 ? (
              <p className="text-sm text-gray-500 py-4 text-center">No emails sent yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-gray-500 border-b">
                      <th className="py-2 pr-2">When</th>
                      <th className="py-2 pr-2">To</th>
                      <th className="py-2 pr-2">Subject</th>
                      <th className="py-2 pr-2">Type</th>
                      <th className="py-2 pr-2">Result</th>
                    </tr>
                  </thead>
                  <tbody>
                    {log.map((row) => (
                      <tr key={row.id} className="border-b last:border-0 align-top">
                        <td className="py-2 pr-2 whitespace-nowrap text-gray-600">{dateTimeText(row.createdAt)}</td>
                        <td className="py-2 pr-2 break-all">{row.toAddress}</td>
                        <td className="py-2 pr-2">
                          {row.subject}
                          {row.attachmentCount > 0 && (
                            <span className="ml-1 text-xs text-gray-500">({row.attachmentCount} attachment{row.attachmentCount > 1 ? 's' : ''})</span>
                          )}
                        </td>
                        <td className="py-2 pr-2 capitalize text-gray-600">{row.kind}</td>
                        <td className="py-2 pr-2">
                          <span className={`px-2 py-0.5 rounded text-xs font-medium ${STATUS_STYLE[row.status]}`}>{row.status}</span>
                          <span className="ml-1 text-xs text-gray-500">{row.server === 'company' ? 'own server' : 'platform'}</span>
                          {row.error && <div className="text-xs text-red-600 mt-1">{row.error}</div>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-3">
          <div className="bg-white rounded-xl border border-gray-200 p-3">
            <div className="flex items-center gap-2 mb-2">
              <Send className="w-5 h-5 text-purple-600" />
              <h2 className="text-lg font-bold text-gray-900">Send a test email</h2>
            </div>
            <p className="text-xs text-gray-500 mb-2">Uses the settings on screen, including unsaved changes.</p>
            <input
              type="email"
              value={testTo}
              onChange={(e) => setTestTo(e.target.value)}
              placeholder="you@yourcompany.com"
              className={`${input} mb-2`}
            />
            <button
              onClick={handleTest}
              disabled={!testTo || testing}
              className="w-full px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 font-medium flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              {testing ? 'Sending…' : 'Send test'}
            </button>
            {testResult && (
              <div
                className={`mt-2 rounded-lg p-2 text-sm flex items-start gap-2 ${testResult.ok ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}
              >
                {testResult.ok ? <CheckCircle className="w-4 h-4 mt-0.5" /> : <XCircle className="w-4 h-4 mt-0.5" />}
                <span className="break-words">{testResult.text}</span>
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-3">
            <h2 className="text-lg font-bold text-gray-900 mb-2">This month</h2>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div className="bg-gray-50 rounded-lg p-2">
                <p className="text-gray-500">Sent (24 h)</p>
                <p className="text-xl font-bold text-gray-900">{(stats.sent24h ?? 0).toLocaleString()}</p>
              </div>
              <div className="bg-gray-50 rounded-lg p-2">
                <p className="text-gray-500">Sent</p>
                <p className="text-xl font-bold text-gray-900">{(stats.sentThisMonth ?? 0).toLocaleString()}</p>
              </div>
              <div className="bg-gray-50 rounded-lg p-2">
                <p className="text-gray-500">Failed</p>
                <p className="text-xl font-bold text-red-600">{(stats.failed ?? 0).toLocaleString()}</p>
              </div>
              <div className="bg-gray-50 rounded-lg p-2">
                <p className="text-gray-500">Delivered to server</p>
                <p className="text-xl font-bold text-green-600">{stats.sentThisMonth + stats.failed > 0 ? `${stats.deliveryRate}%` : '—'}</p>
              </div>
            </div>
            {stats.skipped > 0 && <p className="mt-2 text-xs text-gray-500">{stats.skipped} skipped while sending was off.</p>}
            <p className="mt-2 text-xs text-gray-500 flex gap-1">
              <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              Counts are of emails accepted by the mail server; test emails are not counted. Opens and clicks are not tracked.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
