/**
 * The colour palettes a user can pick. The colours themselves live in
 * src/app/globals.css under [data-palette]; `stops` repeats the six named
 * stops of each so the picker can show them all at once.
 */
export const PALETTES = [
  {
    id: 'sapphire',
    name: 'Royal Sapphire',
    stops: ['#091747', '#17317F', '#2550B8', '#6B93E3', '#B4CCF8', '#E6F0FF'],
  },
  {
    id: 'ice',
    name: 'Arctic Ice',
    stops: ['#0B2A3D', '#134A66', '#1A6A91', '#58A9CC', '#A9DAF0', '#E6F8FF'],
  },
  {
    id: 'teal',
    name: 'Teal Ocean',
    stops: ['#062C30', '#0A4A4E', '#0E6E6E', '#4BAEA4', '#9BDDD2', '#D9FAF6'],
  },
] as const;

/** 'company' is the company's own colour, offered when branding sets one. */
export type PaletteId = (typeof PALETTES)[number]['id'] | 'company';

export const DEFAULT_PALETTE: PaletteId = 'sapphire';

export function isPaletteId(value: unknown): value is PaletteId {
  return value === 'company' || PALETTES.some((p) => p.id === value);
}

type Rgb = [number, number, number];

const HEX = /^#([0-9a-f]{6})$/i;
const WHITE: Rgb = [255, 255, 255];
const INK: Rgb = [10, 14, 22];

/** How far each step is from the company colour: + towards white, - towards ink. */
const STEP_MIX: Record<number, number> = {
  50: 0.92, 100: 0.84, 200: 0.68, 300: 0.5, 400: 0.3, 500: 0.14,
  600: 0, 700: -0.18, 800: -0.36, 900: -0.54, 950: -0.7,
};

function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return a.map((v, i) => Math.round(v + (b[i] - v) * t)) as Rgb;
}

function luminance(c: Rgb): number {
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * A full scale from one company colour, as "r g b" per step. Buttons put white
 * text on step 600, so a light colour is darkened until that is readable.
 */
export function scaleFromHex(hex: string | null | undefined): Record<string, string> | null {
  const m = HEX.exec(hex ?? '');
  if (!m) return null;
  const n = parseInt(m[1], 16);
  let base: Rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  while (1.05 / (luminance(base) + 0.05) < 4.5) base = mix(base, INK, 0.08);
  const out: Record<string, string> = {};
  for (const [step, t] of Object.entries(STEP_MIX)) {
    out[step] = (t >= 0 ? mix(base, WHITE, t) : mix(base, INK, -t)).join(' ');
  }
  return out;
}

/**
 * Applies a palette to the page. With no choice made, a company that set its
 * own colour gets that; everyone else gets the default.
 */
export function applyPalette(choice: PaletteId | null, companyColor: string | null): PaletteId {
  const company = scaleFromHex(companyColor);
  let id: PaletteId = choice ?? (company ? 'company' : DEFAULT_PALETTE);
  if (id === 'company' && !company) id = DEFAULT_PALETTE;
  if (typeof document === 'undefined') return id;
  const root = document.documentElement;
  root.dataset.palette = id;
  for (const step of Object.keys(STEP_MIX)) {
    if (id === 'company' && company) root.style.setProperty(`--p-${step}`, company[step]);
    else root.style.removeProperty(`--p-${step}`);
  }
  return id;
}
