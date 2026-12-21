/** Colour helpers for applying a company's branding to the app's CSS variables. */

const HEX = /^#([0-9a-f]{6})$/i;

/** "#0074d9" -> "0 116 217" (for rgb(var(--x) / alpha)). */
export function hexToRgbTriplet(hex: string | null | undefined): string | null {
  const m = HEX.exec(hex ?? '');
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

/** "#0074d9" -> "208.6 100% 42.5%" (shadcn's hsl(var(--primary)) format). */
export function hexToHslTriplet(hex: string | null | undefined): string | null {
  const m = HEX.exec(hex ?? '');
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  const round = (x: number) => Math.round(x * 10) / 10;
  return `${round(h)} ${round(s * 100)}% ${round(l * 100)}%`;
}

/** White or near-black text, whichever reads better on `hex`. */
export function foregroundHsl(hex: string | null | undefined): string {
  const rgb = hexToRgbTriplet(hex);
  if (!rgb) return '210 40% 98%';
  const [r, g, b] = rgb.split(' ').map(Number);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? '222.2 47.4% 11.2%' : '210 40% 98%';
}
