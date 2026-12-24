import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * A dropdown names its list by key. A key that no company has would leave the
 * dropdown empty, so every key a screen uses must be a standard list.
 */
const SRC = join(__dirname, '..');
const STANDARD = join(SRC, '../../backend/src/modules/common-masters/option-lists/standard-lists.ts');

const files = (readdirSync(SRC, { recursive: true }) as string[]).filter(
  (f) => /\.tsx?$/.test(f) && !/\.(test|spec)\.tsx?$/.test(f),
);
const USES = [
  /<ListSelect(?:\s+keepEmpty)?\s+list="([^"]+)"/g,
  /\b(?:listStart|listStartNumber|useOptionList|useListValues)(?:<[^>]+>)?\('([^']+)'\)/g,
  /\btype: 'select',(?: required: true,)? list: '([^']+)'/g,
];

describe('dropdown lists', () => {
  const keys = [...readFileSync(STANDARD, 'utf8').matchAll(/^ {4}key: '([^']+)',$/gm)].map((m) => m[1]);

  it('are defined once each', () => {
    expect(keys.length).toBeGreaterThan(500);
    expect(keys.filter((key, i) => keys.indexOf(key) !== i)).toEqual([]);
  });

  it('exist for every key a screen uses', () => {
    const known = new Set(keys);
    const unknown = files.flatMap((f) => {
      const text = readFileSync(join(SRC, f), 'utf8');
      return USES.flatMap((use) => [...text.matchAll(use)])
        .filter((m) => !known.has(m[1]))
        .map((m) => `${f}: ${m[1]}`);
    });
    expect(unknown).toEqual([]);
  });

  // A filter that starts on the default of its list hides every other record.
  it('do not give a filter a start value', () => {
    const wrong = files.flatMap((f) => {
      const text = readFileSync(join(SRC, f), 'utf8');
      return [...text.matchAll(/const \[(\w+), \w+\] = useState(?:<[^>]*>)?\((?:\(\) => )?listStart\(/g)]
        .filter((m) => new RegExp(`\\b${m[1]} === '(?:all\\b|ALL\\b|All\\b)`).test(text))
        .map((m) => `${f}: ${m[1]}`);
    });
    expect(wrong).toEqual([]);
  });
});
