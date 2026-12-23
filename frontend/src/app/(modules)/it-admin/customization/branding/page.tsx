'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Image as ImageIcon, Palette, RotateCcw, Save } from 'lucide-react';
import { ItAdminService } from '@/services/it-admin.service';
import { CompanyProfileService } from '@/services/company-profile.service';
import { AttachmentsService } from '@/services/attachments.service';
import { applyAccent } from '@/components/layout/useCompanyBranding';
import { useUserPreference } from '@/contexts/UserPreferenceContext';
import { PALETTES } from '@/lib/palette';

/** Stored per company (it.branding) and applied to everyone's app by the server's branding endpoint. */
interface BrandingSettings {
  primaryColor: string | null;
  accentColor: string | null;
  showLogoInHeader: boolean;
}

const PRODUCT_DEFAULTS = { primaryColor: '#2550b8', accentColor: '#6b93e3' };
const EMPTY: BrandingSettings = { primaryColor: null, accentColor: null, showLogoInHeader: false };

function normalise(value: unknown): BrandingSettings {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, any>;
  const hex = (x: unknown) => (typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x) ? x.toLowerCase() : null);
  return {
    primaryColor: hex(v.primaryColor ?? v.colors?.primary),
    accentColor: hex(v.accentColor ?? v.colors?.accent ?? v.colors?.secondary),
    showLogoInHeader: v.showLogoInHeader === true,
  };
}

export default function BrandingPage() {
  const [settings, setSettings] = useState<BrandingSettings>(EMPTY);
  const [baseline, setBaseline] = useState<BrandingSettings>(EMPTY);
  const [logo, setLogo] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);

  const { preferences, activePalette, setCompanyColor } = useUserPreference();
  const show = (b: BrandingSettings) => {
    setCompanyColor(b.primaryColor);
    applyAccent(b.accentColor);
  };

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      ItAdminService.getConfigValue('it.branding').catch(() => null),
      CompanyProfileService.get().catch(() => null),
    ]).then(([config, company]) => {
      if (cancelled) return;
      const loaded = normalise(config?.value);
      setSettings(loaded);
      setBaseline(loaded);
      setLogo(company?.logoUrl ?? null);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const dirty = JSON.stringify(settings) !== JSON.stringify(baseline);

  const update = (patch: Partial<BrandingSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    setBanner(null);
    show(next); // live preview on this page
  };

  const save = async () => {
    setSaving(true);
    try {
      const res = await ItAdminService.setConfigValue('it.branding', settings);
      const saved = normalise(res?.value);
      setSettings(saved);
      setBaseline(saved);
      show(saved);
      setBanner({ ok: true, text: 'Branding saved. Everyone in your company sees it the next time a page loads.' });
    } catch (e) {
      setBanner({ ok: false, text: (e as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const discard = () => {
    setSettings(baseline);
    show(baseline);
    setBanner(null);
  };

  const colorField = (key: 'primaryColor' | 'accentColor', label: string, help: string) => {
    const value = settings[key] ?? PRODUCT_DEFAULTS[key];
    return (
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
        <div className="flex items-center gap-2">
          <input
            type="color"
            value={value}
            onChange={(e) => update({ [key]: e.target.value.toLowerCase() } as Partial<BrandingSettings>)}
            className="h-10 w-14 rounded border border-gray-300 cursor-pointer"
          />
          <input
            value={settings[key] ?? ''}
            onChange={(e) => {
              const v = e.target.value.trim();
              update({ [key]: /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : v ? settings[key] : null } as Partial<BrandingSettings>);
            }}
            placeholder={`${PRODUCT_DEFAULTS[key]} (product default)`}
            className="flex-1 px-3 py-2 border border-gray-300 rounded-lg font-mono text-sm"
          />
          {settings[key] && (
            <button
              type="button"
              onClick={() => update({ [key]: null } as Partial<BrandingSettings>)}
              className="text-sm text-gray-600 hover:text-gray-900"
            >
              Use default
            </button>
          )}
        </div>
        <p className="text-xs text-gray-500 mt-1">{help}</p>
      </div>
    );
  };

  if (loading) {
    return <div className="w-full min-h-screen bg-gray-50 p-3 text-sm text-gray-500">Loading branding…</div>;
  }

  return (
    <div className="w-full min-h-screen bg-gray-50 p-3">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Link href="/it-admin" className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm">
            <ArrowLeft className="w-5 h-5 text-gray-600" />
            <span className="text-gray-700">Back</span>
          </Link>
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Branding</h1>
            <p className="text-gray-600 mt-1">Your company&apos;s colours and logo in the app, for everyone in your company</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={discard}
            disabled={!dirty}
            className="px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm flex items-center gap-1.5 disabled:opacity-50"
          >
            <RotateCcw className="w-4 h-4" />
            Discard
          </button>
          <button
            onClick={() => void save()}
            disabled={!dirty || saving}
            className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm flex items-center gap-1.5 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`mb-3 rounded-lg p-3 text-sm border ${banner.ok ? 'bg-green-50 border-green-200 text-green-700' : 'bg-red-50 border-red-200 text-red-700'}`}
        >
          {banner.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="lg:col-span-2 space-y-3">
          <div className="bg-white rounded-xl border border-gray-200 p-3 space-y-3">
            <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
              <Palette className="w-5 h-5 text-pink-600" />
              Colours
            </h2>
            {colorField('primaryColor', 'Primary colour', 'The menu, links and buttons. Shades are worked out from it. People who picked their own colours keep them.')}
            {colorField('accentColor', 'Accent colour', 'The marker on the current menu entry.')}
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-3">
            <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2 mb-2">
              <ImageIcon className="w-5 h-5 text-purple-600" />
              Logo
            </h2>
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.showLogoInHeader}
                disabled={!logo}
                onChange={(e) => update({ showLogoInHeader: e.target.checked })}
                className="mt-1 w-4 h-4"
              />
              <span>
                <span className="font-medium text-gray-900">Show our logo in the app header</span>
                <span className="block text-sm text-gray-500">
                  {logo ? (
                    <>Uses the logo from the company profile.</>
                  ) : (
                    <>
                      Upload a logo on the <Link href="/it-admin/system/company" className="text-primary underline">company profile</Link> first.
                    </>
                  )}
                </span>
              </span>
            </label>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-3 h-fit">
          <h2 className="text-lg font-bold text-gray-900 mb-2">Preview</h2>
          <div className="rounded-lg border border-gray-200 overflow-hidden">
            <div className="h-10 px-3 flex items-center gap-2 border-b border-gray-200">
              {settings.showLogoInHeader && logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={AttachmentsService.resolveUrl(logo)} alt="Company logo" className="max-h-7 max-w-[120px] object-contain" />
              ) : (
                <span className="text-sm font-semibold text-gray-700">OptiForge</span>
              )}
              <span className="ml-auto px-2 py-0.5 rounded bg-primary-950 border-l-2 border-brand-accent text-white text-xs">Menu</span>
            </div>
            <div className="p-3 space-y-2">
              <span className="inline-block px-3 py-1.5 rounded bg-primary text-primary-foreground text-sm">Primary button</span>
              <p className="text-sm text-primary-700">A highlighted link</p>
            </div>
          </div>
          <p className="text-xs text-gray-500 mt-2">
            {settings.primaryColor && activePalette !== 'company'
              ? `You picked ${PALETTES.find((p) => p.id === preferences.palette)?.name ?? 'your own colours'} for yourself, so you see those. Choose "Company colours" in the header to see these.`
              : 'This page already shows your unsaved colours.'}
          </p>
        </div>
      </div>
    </div>
  );
}
