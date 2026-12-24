'use client';

import { useEffect, useState } from 'react';
import apiClient from '@/lib/api-client';
import { useUserPreferenceOptional } from '@/contexts/UserPreferenceContext';
import { hexToRgbTriplet } from '@/lib/branding';
import { setCompanyCurrency } from '@/lib/currency';

export interface CompanyBranding {
  primaryColor: string | null;
  accentColor: string | null;
  showLogoInHeader: boolean;
  logo: string | null;
  companyName: string | null;
  /** The company's base currency, such as INR. */
  currency?: string | null;
}

/** Sets the company's accent colour (or restores the palette's own). */
export function applyAccent(accentColor: string | null | undefined): void {
  if (typeof document === 'undefined') return;
  const rgb = hexToRgbTriplet(accentColor);
  if (rgb) document.documentElement.style.setProperty('--brand-accent', rgb);
  else document.documentElement.style.removeProperty('--brand-accent');
}

/** The signed-in company's branding, applied to the page once loaded. */
export function useCompanyBranding(): CompanyBranding | null {
  const [branding, setBranding] = useState<CompanyBranding | null>(null);
  const setCompanyColor = useUserPreferenceOptional()?.setCompanyColor;
  useEffect(() => {
    let cancelled = false;
    apiClient
      .get<CompanyBranding>('/auth/active-company/branding')
      .then((res) => {
        if (cancelled) return;
        setCompanyCurrency(res.data?.currency);
        setBranding(res.data);
        setCompanyColor?.(res.data?.primaryColor ?? null);
        applyAccent(res.data?.accentColor);
      })
      .catch(() => {
        // not signed in yet, or no branding: keep the product look
      });
    return () => {
      cancelled = true;
    };
  }, [setCompanyColor]);
  return branding;
}
