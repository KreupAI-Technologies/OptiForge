import * as fs from 'fs';
import * as path from 'path';

/**
 * Services used to return built-in mock data unless NEXT_PUBLIC_USE_LIVE_API
 * was set, or kept a USE_MOCK_DATA switch, or answered an API error with
 * invented records (even fake "saved" rows). Data comes from the API only;
 * these checks stop that from coming back.
 */
const SRC = path.resolve(__dirname, '..');
const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? e.name === 'node_modules' || e.name === '__ratchets__' ? [] : walk(path.join(dir, e.name))
      : /\.(ts|tsx)$/.test(e.name) && !/\.(test|spec)\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : [],
  );
const files = walk(SRC);
const rel = (f: string) => path.relative(SRC, f).split(path.sep).join('/');

it('no code switches between mock and live data', () => {
  const offenders = files.filter((f) =>
    /USE_LIVE_API|USE_MOCK_DATA|useMockData|NEXT_PUBLIC_USE_MOCK/.test(fs.readFileSync(f, 'utf8')),
  );
  expect(offenders.map(rel)).toEqual([]);
});

/** Code of each catch block, comments removed. */
function catchBodies(src: string): string[] {
  const out: string[] = [];
  const re = /catch\s*(\([^)]*\))?\s*\{/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    let i = m.index + m[0].length;
    let depth = 1;
    while (i < src.length && depth > 0) {
      if (src[i] === '{') depth++;
      else if (src[i] === '}') depth--;
      i++;
    }
    out.push(src.slice(m.index + m[0].length, i - 1).replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, ''));
  }
  return out;
}

/** Reviewed: test-input fields named "mock", not invented records. */
const ALLOWED = new Set(['components/workflow/TestingSandbox.tsx']);

it('no API error is answered with mock records', () => {
  const MOCK = /\b(mock|MOCK)\w*|\bSAMPLE_\w+|\bDEMO_\w+|\bsample[A-Z]\w*|\bdemo[A-Z]\w*/;
  const offenders = files
    .filter((f) => !ALLOWED.has(rel(f)))
    .filter((f) => catchBodies(fs.readFileSync(f, 'utf8')).some((b) => MOCK.test(b)));
  expect(offenders.map(rel)).toEqual([]);
});
