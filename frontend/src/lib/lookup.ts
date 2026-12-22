/**
 * Style/label maps (`statusConfig[row.status]`) are written for the values a
 * screen knows. A record saved elsewhere can carry another one, and reading
 * `.label` or `.icon` of undefined then takes the whole page down. `lookup`
 * answers with a neutral entry instead: the map's own shape, with the unknown
 * value as its label.
 */
const NEUTRAL_CLASSES = 'bg-gray-100 text-gray-800 border-gray-200';

function humanise(key: unknown): string {
  const s = String(key ?? '').replace(/[_-]+/g, ' ').trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '—';
}

export function lookup<V>(map: { [k: string]: V } | Record<string, V>, key: unknown): V {
  const hit = (map as Record<string, V>)[String(key)];
  if (hit !== undefined) return hit;
  const sample = Object.values(map)[0] as V;
  if (typeof sample === 'string') return (/\b(bg|text|border)-/.test(sample) ? NEUTRAL_CLASSES : humanise(key)) as V;
  if (sample && typeof sample === 'object' && !('$$typeof' in sample)) {
    const neutral: Record<string, unknown> = { ...(sample as Record<string, unknown>) };
    for (const [k, v] of Object.entries(neutral)) {
      if (/^(label|text|name|title)$/.test(k) && typeof v === 'string' && !/\b(bg|text)-/.test(v)) neutral[k] = humanise(key);
      else if (typeof v === 'string' && /\b(bg|text|border)-/.test(v)) {
        neutral[k] = /\bbg-/.test(v) ? (/\btext-/.test(v) ? NEUTRAL_CLASSES : 'bg-gray-100') : /\btext-/.test(v) ? 'text-gray-700' : 'border-gray-200';
      }
    }
    return neutral as V;
  }
  return sample;
}
