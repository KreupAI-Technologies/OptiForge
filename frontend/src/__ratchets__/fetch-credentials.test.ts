import * as fs from 'fs';
import * as path from 'path';

/**
 * Auth is an HttpOnly cookie. fetch() only sends it to another origin (the
 * frontend on :3000, the API on :3001 or its own host) with
 * credentials: 'include'; without it every call is a 401. Every fetch to the
 * API must say so (the axios clients set withCredentials).
 */
const SRC = path.resolve(__dirname, '..');
const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? e.name === 'node_modules' || e.name === '__ratchets__' ? [] : walk(path.join(dir, e.name))
      : /\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : [],
  );

/** The text between fetch( and its closing parenthesis. */
function callArgs(src: string, open: number): string {
  let depth = 1;
  for (let i = open; i < src.length; i++) {
    const ch = src[i];
    if (ch === '(') depth++;
    else if (ch === ')' && --depth === 0) return src.slice(open, i);
  }
  return src.slice(open);
}

const API_URL = /API_BASE_URL|API_BASE\b|API_URL|baseUrl|\/api\/v1/;

it('every fetch to the API sends the auth cookie', () => {
  const offenders: string[] = [];
  for (const file of walk(SRC)) {
    const src = fs.readFileSync(file, 'utf8');
    for (const m of src.matchAll(/(?<![\w.])fetch\(/g)) {
      const args = callArgs(src, m.index! + m[0].length);
      const firstArg = args.split(',')[0];
      if (API_URL.test(firstArg) && !args.includes('credentials')) {
        offenders.push(`${path.relative(SRC, file)}:${src.slice(0, m.index).split('\n').length}`);
      }
    }
  }
  expect(offenders).toEqual([]);
});
