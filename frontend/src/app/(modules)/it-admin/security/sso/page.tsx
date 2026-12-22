'use client';

import { dateTimeText } from '@/lib/date-text';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, CheckCircle, Copy, Globe, Lock, RefreshCw, Save, Server, Shield, XCircle } from 'lucide-react';
import { ItAdminService, SsoProvider, SsoSettingsDto, SsoSettingsInput } from '@/services/it-admin.service';

const PROVIDERS: { id: SsoProvider; label: string; mark: string; issuerHint: string; help: string }[] = [
  {
    id: 'google',
    label: 'Google Workspace',
    mark: 'G',
    issuerHint: 'https://accounts.google.com',
    help: 'Google Cloud console > APIs & Services > Credentials > Create OAuth client ID (Web application).',
  },
  {
    id: 'azure',
    label: 'Microsoft Entra ID',
    mark: 'M',
    issuerHint: 'https://login.microsoftonline.com/<tenant-id>/v2.0',
    help: 'Entra admin center > App registrations > New registration (Web). Use your tenant ID in the issuer, not "common".',
  },
  {
    id: 'okta',
    label: 'Okta',
    mark: 'O',
    issuerHint: 'https://<your-org>.okta.com',
    help: 'Okta admin > Applications > Create App Integration > OIDC, Web Application.',
  },
  {
    id: 'oidc',
    label: 'Other OpenID Connect',
    mark: 'ID',
    issuerHint: 'https://idp.example.com',
    help: 'Any provider with an OpenID Connect discovery document (Keycloak, Auth0, OneLogin, ...).',
  },
];

interface FormState {
  enabled: boolean;
  provider: SsoProvider;
  issuer: string;
  clientId: string;
  clientSecret: string;
  allowedDomains: string[];
  requireSso: boolean;
}

function toForm(s: SsoSettingsDto): FormState {
  return {
    enabled: s.enabled,
    provider: s.provider,
    issuer: s.issuer ?? '',
    clientId: s.clientId ?? '',
    clientSecret: '',
    allowedDomains: s.allowedDomains,
    requireSso: s.requireSso,
  };
}

function toInput(f: FormState): SsoSettingsInput {
  return {
    enabled: f.enabled,
    provider: f.provider,
    issuer: (f.issuer ?? '').trim() || null,
    clientId: (f.clientId ?? '').trim() || null,
    ...(f.clientSecret ? { clientSecret: f.clientSecret } : {}),
    allowedDomains: f.allowedDomains,
    requireSso: f.requireSso,
  };
}

export default function SSOPage() {
  const [saved, setSaved] = useState<SsoSettingsDto | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [dirty, setDirty] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const [domainInput, setDomainInput] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    ItAdminService.getSsoSettings()
      .then((s) => {
        setSaved(s);
        setForm(toForm(s));
      })
      .catch((e: Error) => setLoadError(e.message));
  }, []);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
    setDirty(true);
    setBanner(null);
  };

  const addDomain = () => {
    if (!form) return;
    const d = domainInput.trim().toLowerCase().replace(/^@/, '');
    if (!d) return;
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d)) {
      setBanner({ ok: false, text: `"${d}" is not a valid domain.` });
      return;
    }
    if (!form.allowedDomains.includes(d)) set('allowedDomains', [...form.allowedDomains, d]);
    setDomainInput('');
  };

  const save = async () => {
    if (!form) return;
    setSaving(true);
    try {
      const s = await ItAdminService.saveSsoSettings(toInput(form));
      setSaved(s);
      setForm(toForm(s));
      setDirty(false);
      setBanner({
        ok: true,
        text: s.enabled
          ? 'SSO is on. Users of these domains can now choose "Sign in with SSO" on the login page.'
          : 'SSO settings saved (SSO is off).',
      });
    } catch (e) {
      setBanner({ ok: false, text: (e as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const test = async () => {
    if (!form) return;
    setTesting(true);
    try {
      const res = await ItAdminService.testSsoSettings(toInput(form));
      setBanner({ ok: res.ok, text: res.message });
    } catch (e) {
      setBanner({ ok: false, text: (e as Error).message });
    } finally {
      setTesting(false);
    }
  };

  const copyRedirect = async () => {
    if (!saved) return;
    try {
      await navigator.clipboard.writeText(saved.redirectUri);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setBanner({ ok: false, text: 'Could not copy; select the address and copy it manually.' });
    }
  };

  if (loadError) {
    return (
      <div className="w-full min-h-screen bg-gray-50 p-3">
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 text-sm">Could not load SSO settings: {loadError}</div>
      </div>
    );
  }
  if (!form || !saved) {
    return <div className="w-full min-h-screen bg-gray-50 p-3 text-sm text-gray-500">Loading SSO settings…</div>;
  }

  const provider = PROVIDERS.find((p) => p.id === form.provider) ?? PROVIDERS[3];
  const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500';
  const label = 'block text-sm font-medium text-gray-700 mb-1';

  return (
    <div className="w-full min-h-screen bg-gray-50 p-3">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Link href="/it-admin" className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm">
            <ArrowLeft className="w-5 h-5 text-gray-600" />
            <span className="text-gray-700">Back</span>
          </Link>
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Single Sign-On (SSO)</h1>
            <p className="text-gray-600 mt-1">Let your people sign in with your company identity provider (OpenID Connect)</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2 text-sm font-medium text-gray-700 cursor-pointer">
            <input type="checkbox" checked={form.enabled} onChange={(e) => set('enabled', e.target.checked)} className="w-4 h-4" />
            SSO on
          </label>
          <button
            onClick={() => void test()}
            disabled={testing || !form.issuer}
            className="px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${testing ? 'animate-spin' : ''}`} />
            Check provider
          </button>
          <button
            onClick={() => void save()}
            disabled={!dirty || saving}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm flex items-center gap-1.5 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`mb-3 rounded-lg p-3 text-sm border flex items-start gap-2 ${banner.ok ? 'bg-green-50 border-green-200 text-green-700' : 'bg-red-50 border-red-200 text-red-700'}`}
        >
          {banner.ok ? <CheckCircle className="w-4 h-4 mt-0.5" /> : <XCircle className="w-4 h-4 mt-0.5" />}
          <span className="break-words">{banner.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="lg:col-span-2 space-y-3">
          <div className="bg-white rounded-xl border border-gray-200 p-3">
            <h2 className="text-lg font-bold text-gray-900 mb-3 flex items-center gap-2">
              <Server className="w-5 h-5 text-blue-600" />
              Identity provider
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-3">
              {PROVIDERS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    set('provider', p.id);
                    if (!form.issuer && p.id === 'google') set('issuer', p.issuerHint);
                  }}
                  className={`flex flex-col items-center p-3 border rounded-xl text-sm ${form.provider === p.id ? 'border-blue-500 bg-blue-50 text-blue-700 ring-1 ring-blue-500' : 'border-gray-200 hover:bg-gray-50'}`}
                >
                  <span className="w-8 h-8 mb-1 rounded-full bg-white shadow-sm flex items-center justify-center font-bold">{p.mark}</span>
                  {p.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-gray-500 mb-3">{provider.help}</p>
            <div className="space-y-2">
              <div>
                <label className={label}>Issuer URL *</label>
                <input value={form.issuer} onChange={(e) => set('issuer', e.target.value)} placeholder={provider.issuerHint} className={input} />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <div>
                  <label className={label}>Client ID *</label>
                  <input value={form.clientId} onChange={(e) => set('clientId', e.target.value)} autoComplete="off" className={input} />
                </div>
                <div>
                  <label className={label}>
                    <Lock className="w-4 h-4 inline mr-1" />
                    Client secret *
                  </label>
                  <input
                    type="password"
                    value={form.clientSecret}
                    onChange={(e) => set('clientSecret', e.target.value)}
                    autoComplete="new-password"
                    placeholder={saved.hasClientSecret ? 'Saved (leave blank to keep)' : ''}
                    className={input}
                  />
                </div>
              </div>
              <p className="text-xs text-gray-500">The client secret is stored encrypted and never shown again.</p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-3">
            <h2 className="text-lg font-bold text-gray-900 mb-2 flex items-center gap-2">
              <Globe className="w-5 h-5 text-green-600" />
              Email domains
            </h2>
            <p className="text-sm text-gray-600 mb-2">
              People whose work email is in one of these domains sign in here. Their user account must already exist in this company with
              the same email.
            </p>
            <div className="flex gap-2 mb-2">
              <input
                value={domainInput}
                onChange={(e) => setDomainInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addDomain();
                  }
                }}
                placeholder="yourcompany.com"
                className={input}
              />
              <button type="button" onClick={addDomain} className="px-3 py-2 bg-gray-800 text-white rounded-lg text-sm">
                Add
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {(form.allowedDomains ?? []).length === 0 && <span className="text-sm text-gray-400">No domains yet</span>}
              {(form.allowedDomains ?? []).map((d) => (
                <span key={d} className="inline-flex items-center gap-1 px-2 py-1 bg-gray-100 rounded-full text-sm">
                  {d}
                  <button
                    type="button"
                    onClick={() => set('allowedDomains', (form.allowedDomains ?? []).filter((x) => x !== d))}
                    className="text-gray-500 hover:text-red-600"
                    aria-label={`Remove ${d}`}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-3">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={form.requireSso}
                disabled={!form.enabled}
                onChange={(e) => set('requireSso', e.target.checked)}
                className="mt-1 w-4 h-4"
              />
              <span>
                <span className="font-medium text-gray-900">Require SSO</span>
                <span className="block text-sm text-gray-500">
                  Users of these domains can no longer sign in with a password. System administrators keep password sign-in.
                </span>
              </span>
            </label>
          </div>
        </div>

        <div className="space-y-3">
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-3">
            <h3 className="font-bold text-blue-900 mb-2 flex items-center gap-2">
              <Shield className="w-5 h-5" />
              Redirect URI
            </h3>
            <p className="text-sm text-blue-800 mb-2">Register this address at your identity provider:</p>
            <code className="block text-xs bg-white border border-blue-200 rounded p-2 break-all">{saved.redirectUri}</code>
            <button onClick={() => void copyRedirect()} className="mt-2 text-sm text-blue-700 hover:underline flex items-center gap-1">
              <Copy className="w-4 h-4" />
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-3 text-sm space-y-1">
            <h3 className="font-bold text-gray-900 mb-1">Status</h3>
            <div className="flex justify-between">
              <span className="text-gray-500">SSO</span>
              <span className={saved.enabled ? 'text-green-700 font-medium' : 'text-gray-600'}>{saved.enabled ? 'On' : 'Off'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Last SSO sign-in</span>
              <span className="text-gray-900">{saved.lastLoginAt ? dateTimeText(saved.lastLoginAt) : 'Never'}</span>
            </div>
          </div>

          <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-3">
            <h3 className="font-bold text-yellow-800 mb-1 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5" />
              Before requiring SSO
            </h3>
            <p className="text-sm text-yellow-700">
              Sign in once with SSO yourself. Two-factor sign-in is then handled by your identity provider, not by OptiForge.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
