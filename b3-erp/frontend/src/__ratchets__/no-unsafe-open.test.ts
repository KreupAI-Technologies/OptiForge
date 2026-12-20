import * as fs from 'fs';
import * as path from 'path';

/**
 * Links from stored data are opened with openUrl (lib/safe-url), which
 * refuses javascript:/data: links: window.open runs such a link in a window
 * of this app's origin. window.open is only called with a literal string.
 */
const SRC = path.resolve(__dirname, '..');
const ALLOWED = new Set(['lib/safe-url.ts', 'lib/safe-url.test.ts']);
const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? e.name === 'node_modules' || e.name === '__ratchets__' ? [] : walk(path.join(dir, e.name))
      : /\.(ts|tsx)$/.test(e.name) ? [path.join(dir, e.name)] : [],
  );

it('window.open is never given a link from data', () => {
  const offenders = walk(SRC)
    .filter((f) => !ALLOWED.has(path.relative(SRC, f)))
    .flatMap((f) =>
      fs
        .readFileSync(f, 'utf8')
        .split('\n')
        .map((line, i) => ({ line, at: `${path.relative(SRC, f)}:${i + 1}` }))
        .filter(({ line }) => /window\.open\((?!\s*['"])/.test(line))
        .map(({ at }) => at),
    );
  expect(offenders).toEqual([]);
});
