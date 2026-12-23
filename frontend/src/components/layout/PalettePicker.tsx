'use client';

import { Check } from 'lucide-react';
import { useUserPreference } from '@/contexts/UserPreferenceContext';
import { PALETTES, scaleFromHex, type PaletteId } from '@/lib/palette';

const STEPS = ['950', '800', '600', '400', '200', '50'];

interface PalettePickerProps {
  /** Called after the colours change on screen; `saved` rejects if the account save fails. */
  onPick?: (saved: Promise<void>) => void;
}

/** The colour choices, each showing its six variants. Applies as soon as one is picked. */
export default function PalettePicker({ onPick }: PalettePickerProps) {
  const { activePalette, companyColor, updateAppearance } = useUserPreference();

  const company = scaleFromHex(companyColor);
  const options: { id: PaletteId; name: string; colors: string[] }[] = [
    ...PALETTES.map((p) => ({ id: p.id, name: p.name, colors: [...p.stops] })),
    ...(company
      ? [{ id: 'company' as const, name: 'Company colours', colors: STEPS.map((s) => `rgb(${company[s]})`) }]
      : []),
  ];

  const pick = (palette: PaletteId) => {
    const saved = updateAppearance({ palette });
    if (onPick) onPick(saved);
    else saved.catch(() => {
      // kept on this device; the account copy is written on the next change
    });
  };

  return (
    <div role="radiogroup" aria-label="Colour palette" className="space-y-1">
      {options.map((o) => {
        const active = o.id === activePalette;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => pick(o.id)}
            className={`flex w-full items-center gap-3 rounded border px-2 py-1.5 text-left ${
              active ? 'border-primary-600 bg-primary-50' : 'border-transparent hover:bg-gray-50'
            }`}
          >
            <span className="flex h-5 w-24 flex-shrink-0 overflow-hidden rounded-sm border border-gray-200">
              {o.colors.map((c) => (
                <span key={c} className="flex-1" style={{ backgroundColor: c }} />
              ))}
            </span>
            <span className="flex-1 text-sm text-gray-900">{o.name}</span>
            {active && <Check className="h-4 w-4 text-primary-600" />}
          </button>
        );
      })}
    </div>
  );
}
