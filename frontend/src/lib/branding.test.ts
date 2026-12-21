import { foregroundHsl, hexToHslTriplet, hexToRgbTriplet } from './branding';

describe('branding colours', () => {
  it('converts hex to the CSS variable formats', () => {
    expect(hexToRgbTriplet('#0074d9')).toBe('0 116 217');
    expect(hexToHslTriplet('#ff0000')).toBe('0 100% 50%');
    expect(hexToHslTriplet('#ffffff')).toBe('0 0% 100%');
    expect(hexToRgbTriplet('red')).toBeNull();
  });

  it('picks readable text for the button colour', () => {
    expect(foregroundHsl('#ffff00')).toBe('222.2 47.4% 11.2%');
    expect(foregroundHsl('#1d4ed8')).toBe('210 40% 98%');
  });
});
