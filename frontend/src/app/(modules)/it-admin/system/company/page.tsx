'use client';

import { Button } from '@/components/ui/button';
import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Building2, Calendar, Globe, Mail, MapPin, Phone, Save, Upload } from 'lucide-react';
import { CompanyProfile, CompanyProfileInput, CompanyProfileService } from '@/services/company-profile.service';
import { AttachmentsService } from '@/services/attachments.service';

const EMPTY: CompanyProfileInput = {
  name: '',
  legalName: '',
  taxId: '',
  registrationNumber: '',
  address: '',
  email: '',
  phone: '',
  website: '',
};

function toForm(c: CompanyProfile): CompanyProfileInput {
  return {
    name: c.name ?? '',
    legalName: c.legalName ?? '',
    taxId: c.taxId ?? '',
    registrationNumber: c.registrationNumber ?? '',
    address: c.address ?? '',
    email: c.email ?? '',
    phone: c.phone ?? '',
    website: c.website ?? '',
  };
}

function fiscalStartLabel(value: string | null): string {
  if (!value) return 'Not set';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', timeZone: 'UTC' });
}

export default function CompanySettingsPage() {
  const router = useRouter();
  const [company, setCompany] = useState<CompanyProfile | null>(null);
  const [form, setForm] = useState<CompanyProfileInput>(EMPTY);
  const [dirty, setDirty] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const [logoBusy, setLogoBusy] = useState(false);
  const logoInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    CompanyProfileService.get()
      .then((c) => {
        setCompany(c);
        setForm(toForm(c));
      })
      .catch((e: Error) => setLoadError(e.message));
  }, []);

  const set = (field: keyof CompanyProfileInput, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setDirty(true);
    setBanner(null);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const c = await CompanyProfileService.update(form);
      setCompany(c);
      setForm(toForm(c));
      setDirty(false);
      setBanner({ ok: true, text: 'Company profile saved. Printed documents use it from now on.' });
    } catch (e) {
      setBanner({ ok: false, text: (e as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const handleLogo = async (file: File | undefined) => {
    if (!file) return;
    if (!/^image\/(png|jpeg)$/.test(file.type) || file.size > 2 * 1024 * 1024) {
      setBanner({ ok: false, text: 'Choose a PNG or JPG image up to 2 MB.' });
      return;
    }
    setLogoBusy(true);
    try {
      setCompany(await CompanyProfileService.uploadLogo(file));
      setBanner({ ok: true, text: 'Logo updated.' });
    } catch (e) {
      setBanner({ ok: false, text: (e as Error).message });
    } finally {
      setLogoBusy(false);
      if (logoInput.current) logoInput.current.value = '';
    }
  };

  const handleRemoveLogo = async () => {
    setLogoBusy(true);
    try {
      setCompany(await CompanyProfileService.removeLogo());
    } catch (e) {
      setBanner({ ok: false, text: (e as Error).message });
    } finally {
      setLogoBusy(false);
    }
  };

  if (loadError) {
    return (
      <div className="min-h-screen bg-gray-50 px-3 py-2">
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 text-sm">
          Could not load the company profile: {loadError}
        </div>
      </div>
    );
  }
  if (!company) {
    return <div className="min-h-screen bg-gray-50 px-3 py-2 text-sm text-gray-500">Loading company profile…</div>;
  }

  const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500';
  const label = 'block text-sm font-medium text-gray-700 mb-1';
  const logoSrc = AttachmentsService.resolveUrl(company.logoUrl);

  return (
    <div className="p-3">
      <div className="mb-2 flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={() => router.back()} aria-label="Back">
          <ArrowLeft />
        </Button>
        <div className="flex-1">
          <h1 className="text-xl font-semibold text-gray-900">Company Profile</h1>
          <p className="text-sm text-gray-500 mt-1">Your company&apos;s details, as printed on invoices, orders and letters</p>
        </div>
        <Button
          onClick={handleSave}
          disabled={!dirty || saving}
        >
          <Save />
          {saving ? 'Saving…' : 'Save Changes'}
        </Button>
      </div>

      {banner && (
        <div
          className={`mb-2 rounded-lg p-3 text-sm border ${banner.ok ? 'bg-green-50 border-green-200 text-green-700' : 'bg-red-50 border-red-200 text-red-700'}`}
        >
          {banner.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="lg:col-span-2 space-y-3">
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center gap-2 mb-2">
              <Building2 className="w-4 h-4 text-blue-600" />
              <h2 className="text-base font-semibold text-gray-900">Company</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <div>
                <label className={label}>Company name *</label>
                <input value={form.name} onChange={(e) => set('name', e.target.value)} className={input} />
              </div>
              <div>
                <label className={label}>Legal name</label>
                <input
                  value={form.legalName ?? ''}
                  onChange={(e) => set('legalName', e.target.value)}
                  placeholder="If different from the company name"
                  className={input}
                />
              </div>
              <div>
                <label className={label}>Tax ID (GSTIN) *</label>
                <input value={form.taxId} onChange={(e) => set('taxId', e.target.value)} className={input} />
              </div>
              <div>
                <label className={label}>Registration number (CIN / PAN)</label>
                <input
                  value={form.registrationNumber ?? ''}
                  onChange={(e) => set('registrationNumber', e.target.value)}
                  className={input}
                />
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center gap-2 mb-2">
              <Phone className="w-4 h-4 text-green-600" />
              <h2 className="text-base font-semibold text-gray-900">Contact</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              <div>
                <label className={label}>
                  <Mail className="w-4 h-4 inline mr-1" />
                  Email
                </label>
                <input type="email" value={form.email ?? ''} onChange={(e) => set('email', e.target.value)} className={input} />
              </div>
              <div>
                <label className={label}>
                  <Phone className="w-4 h-4 inline mr-1" />
                  Phone
                </label>
                <input value={form.phone ?? ''} onChange={(e) => set('phone', e.target.value)} className={input} />
              </div>
              <div>
                <label className={label}>
                  <Globe className="w-4 h-4 inline mr-1" />
                  Website
                </label>
                <input
                  value={form.website ?? ''}
                  onChange={(e) => set('website', e.target.value)}
                  placeholder="https://"
                  className={input}
                />
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center gap-2 mb-2">
              <MapPin className="w-4 h-4 text-red-600" />
              <h2 className="text-base font-semibold text-gray-900">Registered address</h2>
            </div>
            <textarea
              rows={4}
              value={form.address ?? ''}
              onChange={(e) => set('address', e.target.value)}
              placeholder={'Street\nCity, State PIN\nCountry'}
              className={input}
            />
            <p className="mt-1 text-xs text-gray-500">Printed line by line on letterheads.</p>
          </div>
        </div>

        <div className="space-y-3">
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center gap-2 mb-2">
              <Upload className="w-4 h-4 text-purple-600" />
              <h2 className="text-base font-semibold text-gray-900">Logo</h2>
            </div>
            <div className="h-28 border border-dashed border-gray-300 rounded-lg flex items-center justify-center bg-gray-50 mb-2">
              {logoSrc ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logoSrc} alt="Company logo" className="max-h-24 max-w-full object-contain" />
              ) : (
                <span className="text-sm text-gray-400">No logo</span>
              )}
            </div>
            <input
              ref={logoInput}
              type="file"
              accept="image/png,image/jpeg"
              className="hidden"
              onChange={(e) => void handleLogo(e.target.files?.[0])}
            />
            <div className="flex gap-2">
              <Button
                onClick={() => logoInput.current?.click()}
                disabled={logoBusy}
                className="flex-1"
              >
                {logoBusy ? 'Uploading…' : company.logoUrl ? 'Replace logo' : 'Upload logo'}
              </Button>
              {company.logoUrl && (
                <button
                  onClick={() => void handleRemoveLogo()}
                  disabled={logoBusy}
                  className="px-3 py-2 text-sm text-gray-600 hover:text-red-600 disabled:opacity-50"
                >
                  Remove
                </button>
              )}
            </div>
            <p className="mt-1 text-xs text-gray-500">PNG or JPG, up to 2 MB.</p>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center gap-2 mb-2">
              <Calendar className="w-4 h-4 text-orange-600" />
              <h2 className="text-base font-semibold text-gray-900">Accounting</h2>
            </div>
            <dl className="text-sm space-y-1">
              <div className="flex justify-between">
                <dt className="text-gray-500">Base currency</dt>
                <dd className="font-medium text-gray-900">{company.baseCurrency}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">Financial year starts</dt>
                <dd className="font-medium text-gray-900">{fiscalStartLabel(company.fiscalYearStart)}</dd>
              </div>
            </dl>
            <p className="mt-2 text-xs text-gray-500">
              These drive the ledger and accounting periods, so only a system administrator can change them.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
