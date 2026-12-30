import * as fs from 'fs';
import * as path from 'path';

/**
 * The access cookie lasts an hour. A plain fetch() to the API then fails with
 * 401 and the form the user filled in is lost; sessionFetch() (lib/session)
 * sends the cookie, renews it and repeats the call. Signing in and out are the
 * calls that must not renew.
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

const WITHOUT_RENEWAL = ['lib/session.ts', 'app/login/page.tsx'];

it('every call to the API renews an expired sign-in', () => {
  const offenders: string[] = [];
  for (const file of walk(SRC)) {
    if (WITHOUT_RENEWAL.includes(path.relative(SRC, file))) continue;
    const src = fs.readFileSync(file, 'utf8');
    for (const m of src.matchAll(/(?<![\w.])fetch\(/g)) {
      const args = callArgs(src, m.index! + m[0].length);
      const firstArg = args.split(',')[0];
      if (API_URL.test(firstArg) && !/\/auth\/(logout|refresh)/.test(firstArg)) {
        offenders.push(`${path.relative(SRC, file)}:${src.slice(0, m.index).split('\n').length}`);
      }
    }
  }
  expect(offenders).toEqual([]);
});
