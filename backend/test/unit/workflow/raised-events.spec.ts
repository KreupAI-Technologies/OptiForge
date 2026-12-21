import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import {
  RAISED_EVENTS,
  raisedEventTypes,
} from '../../../src/modules/workflow/services/raised-events';

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return sources(p);
    return p.endsWith('.ts') && !p.endsWith('.spec.ts') && !p.endsWith('event-bus.service.ts')
      ? [p]
      : [];
  });
}

describe('raised workflow events', () => {
  const code = sources(join(__dirname, '../../../src/modules'))
    .map((f) => readFileSync(f, 'utf8'))
    .join('\n');

  it.each(RAISED_EVENTS.map((e) => [e.value, e.source]))(
    '%s is still raised by %s',
    (_value, source) => {
      expect(code.includes(source)).toBe(true);
    },
  );

  it('lists each event once, grouped', () => {
    const list = raisedEventTypes();
    expect(new Set(list.map((e) => e.value)).size).toBe(list.length);
    expect(list.find((e) => e.value === 'purchase_order.sent')?.group).toBe('purchase');
  });
});
