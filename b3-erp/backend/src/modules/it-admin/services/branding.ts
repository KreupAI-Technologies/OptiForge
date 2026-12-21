/**
 * A company's look in the app (company setting `it.branding`): the header
 * and menu colours, the standard button colour, and whether the company logo
 * (from the company profile) replaces the product logo in the header.
 */
export interface Branding {
  primaryColor: string | null;
  accentColor: string | null;
  showLogoInHeader: boolean;
}

export const BRANDING_KEY = 'it.branding';
const HEX = /^#[0-9a-f]{6}$/i;

function color(v: unknown): string | null {
  return typeof v === 'string' && HEX.test(v.trim()) ? v.trim().toLowerCase() : null;
}

/** Reads a stored value, including the older page's `colors.primary/secondary`. */
export function parseBranding(value: unknown): Branding {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, any>;
  const colors = (v.colors && typeof v.colors === 'object' ? v.colors : {}) as Record<
    string,
    unknown
  >;
  return {
    primaryColor: color(v.primaryColor ?? colors.primary),
    accentColor: color(v.accentColor ?? colors.accent ?? colors.secondary),
    showLogoInHeader: v.showLogoInHeader === true,
  };
}

export function brandingProblems(value: unknown): string[] {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const problems: string[] = [];
  for (const k of ['primaryColor', 'accentColor'] as const) {
    if (v[k] !== undefined && v[k] !== null && v[k] !== '' && !color(v[k]))
      problems.push(`${k} must be a colour like #1d4ed8`);
  }
  return problems;
}
