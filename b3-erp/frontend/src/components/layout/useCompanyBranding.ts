'use client';

import { useEffect, useState } from 'react';
import apiClient from '@/lib/api-client';
import { foregroundHsl, hexToHslTriplet, hexToRgbTriplet } from '@/lib/branding';

export interface CompanyBranding {
  primaryColor: string | null;
  accentColor: string | null;
  showLogoInHeader: boolean;
  logo: string | null;
  companyName: string | null;
}

/** Sets the brand CSS variables for the signed-in company (or restores the defaults). */
export function applyBranding(b: Pick<CompanyBranding, 'primaryColor' | 'accentColor'> | null): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement.style;
  const primaryRgb = hexToRgbTriplet(b?.primaryColor);
  const primaryHsl = hexToHslTriplet(b?.primaryColor);
  const accentRgb = hexToRgbTriplet(b?.accentColor);
  if (primaryRgb && primaryHsl) {
    root.setProperty('--brand-blue', primaryRgb);
    root.setProperty('--primary', primaryHsl);
    root.setProperty('--primary-foreground', foregroundHsl(b?.primaryColor));
    root.setProperty('--ring', primaryHsl);
  } else {
    ['--brand-blue', '--primary', '--primary-foreground', '--ring'].forEach((v) => root.removeProperty(v));
  }
  if (accentRgb) root.setProperty('--brand-red', accentRgb);
  else root.removeProperty('--brand-red');
}

/** The signed-in company's branding, applied to the page once loaded. */
export function useCompanyBranding(): CompanyBranding | null {
  const [branding, setBranding] = useState<CompanyBranding | null>(null);
  useEffect(() => {
    let cancelled = false;
    apiClient
      .get<CompanyBranding>('/auth/active-company/branding')
      .then((res) => {
        if (cancelled) return;
        setBranding(res.data);
        applyBranding(res.data);
      })
      .catch(() => {
        // not signed in yet, or no branding: keep the product look
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return branding;
}
