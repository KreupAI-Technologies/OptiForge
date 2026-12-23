import fs from 'fs';
import path from 'path';
import { applyPalette, isPaletteId, PALETTES, scaleFromHex } from './palette';

const css = fs.readFileSync(path.join(__dirname, '../app/globals.css'), 'utf8');

describe('palettes', () => {
  it('has the same six stops in the stylesheet as in the picker', () => {
    for (const p of PALETTES) {
      const block = css.slice(css.indexOf(`[data-palette='${p.id}']`)).split('}')[0];
      [950, 800, 600, 400, 200, 50].forEach((step, i) => {
        const rgb = p.stops[i].match(/[0-9a-f]{2}/gi)!.map((h) => parseInt(h, 16)).join(' ');
        expect(block).toContain(`--p-${step}: ${rgb};`);
      });
    }
  });

  it('applies the choice and falls back to the default', () => {
    expect(applyPalette('teal', null)).toBe('teal');
    expect(document.documentElement.dataset.palette).toBe('teal');
    expect(applyPalette(null, null)).toBe('sapphire');
    expect(applyPalette('company', null)).toBe('sapphire');
  });

  it('uses the company colour until the user picks another', () => {
    expect(applyPalette(null, '#7a1f2b')).toBe('company');
    expect(document.documentElement.style.getPropertyValue('--p-600')).toBe('122 31 43');
    expect(applyPalette('ice', '#7a1f2b')).toBe('ice');
    expect(document.documentElement.style.getPropertyValue('--p-600')).toBe('');
  });

  it('darkens a light company colour until white text is readable on it', () => {
    const [r, g, b] = scaleFromHex('#ffe600')!['600'].split(' ').map(Number);
    expect(r + g + b).toBeLessThan(330);
    expect(scaleFromHex('yellow')).toBeNull();
  });

  it('rejects unknown ids', () => {
    expect(isPaletteId('ice')).toBe(true);
    expect(isPaletteId('neon')).toBe(false);
  });
});
