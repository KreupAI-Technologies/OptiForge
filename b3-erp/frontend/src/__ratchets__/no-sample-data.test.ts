/**
 * @jest-environment node
 *
 * Ratchet: screens must not invent figures. Counts sample-data generators
 * (generateMock* helpers and Math.random() calls) per file under src/; the
 * per-file counts in no-sample-data-baseline.json may only shrink. A
 * legitimate Math.random() (a client-side id, a retry jitter) can be allowed
 * with a trailing "// sample-data-ok" comment on the same line. Regenerate
 * after removing some with
 *   UPDATE_SAMPLE_DATA=1 npx jest src/__ratchets__/no-sample-data
 */
import * as fs from 'fs';
import * as path from 'path';

const SRC = path.resolve(__dirname, '..');
const BASELINE = path.join(__dirname, 'no-sample-data-baseline.json');
const PATTERN = /generateMock[A-Za-z]*|Math\.random\(\)/g;

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '__ratchets__' || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(e.name) && !/\.(test|spec)\.tsx?$/.test(e.name)) out.push(p);
  }
  return out;
}

function count(file: string): number {
  let n = 0;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (line.includes('sample-data-ok')) continue;
    n += (line.match(PATTERN) ?? []).length;
  }
  return n;
}

describe('no invented sample data', () => {
  const current: Record<string, number> = {};
  for (const f of walk(SRC)) {
    const n = count(f);
    if (n) current[path.relative(SRC, f)] = n;
  }
  if (process.env.UPDATE_SAMPLE_DATA === '1') {
    const sorted = Object.fromEntries(Object.entries(current).sort(([a], [b]) => a.localeCompare(b)));
    fs.writeFileSync(BASELINE, JSON.stringify(sorted, null, 2) + '\n');
  }
  const baseline: Record<string, number> = JSON.parse(fs.readFileSync(BASELINE, 'utf8'));

  it('adds no sample-data generator', () => {
    const grown = Object.entries(current)
      .filter(([f, n]) => n > (baseline[f] ?? 0))
      .map(([f, n]) => `${f}: ${n} (baseline ${baseline[f] ?? 0})`);
    expect(grown).toEqual([]);
  });

  it('baseline is tight (shrink it after removing some)', () => {
    const stale = Object.entries(baseline)
      .filter(([f, n]) => (current[f] ?? 0) < n)
      .map(([f, n]) => `${f}: baseline ${n}, now ${current[f] ?? 0}`);
    expect(stale).toEqual([]);
  });
});
