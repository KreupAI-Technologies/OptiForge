/**
 * @jest-environment node
 *
 * Ratchet: a button whose whole action is a toast ("Downloading report...",
 * "Calendar integration will be implemented") tells the user something
 * happened when nothing did. An onClick, or a handle* function, may not be a
 * bare toast call; do the work (or remove the button) and toast the outcome.
 */
import * as fs from 'fs';
import * as path from 'path';

const SRC = path.resolve(__dirname, '..');
const PATTERNS = [
  /onClick=\{\(\) => (showToast|toast|addToast)\(/,
  /const handle\w+ = \(\) => (showToast|toast|addToast)\(/,
];

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '__ratchets__' || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.tsx$/.test(e.name) && !/\.(test|spec)\.tsx$/.test(e.name)) out.push(p);
  }
  return out;
}

describe('no toast-only actions', () => {
  it('has no button whose only effect is a toast', () => {
    const hits: string[] = [];
    for (const f of walk(SRC)) {
      fs.readFileSync(f, 'utf8')
        .split('\n')
        .forEach((line, i) => {
          if (PATTERNS.some((p) => p.test(line))) hits.push(`${path.relative(SRC, f)}:${i + 1}`);
        });
    }
    expect(hits).toEqual([]);
  });
});
