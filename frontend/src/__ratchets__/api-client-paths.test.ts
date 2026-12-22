import * as fs from 'fs';
import * as path from 'path';

/**
 * lib/api-client adds the `/api/v1` prefix, the session cookie, the token
 * refresh and the server's error text. A path that repeats the prefix calls
 * /api/v1/api/v1/... (404), and a call through bare axios carries no cookie
 * (401): both once left whole master-data screens empty.
 */
const SRC = path.resolve(__dirname, '..');
const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? e.name === 'node_modules' || e.name === '__ratchets__' ? [] : walk(path.join(dir, e.name))
      : /\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : [],
  );
const offenders = (pattern: RegExp, allowed: string[] = []) =>
  walk(SRC)
    .map((f) => path.relative(SRC, f))
    .filter((f) => !allowed.includes(f) && pattern.test(fs.readFileSync(path.join(SRC, f), 'utf8')));

it('no call or base path repeats the /api/v1 prefix', () => {
  expect(offenders(/(?:\.(?:get|post|put|patch|delete)\s*(?:<[^()]*>)?\(|baseUrl\s*=|BASE\w*\s*=)\s*['"`]\/api\/v1/)).toEqual([]);
});

it('no code calls the API through bare axios', () => {
  expect(offenders(/\baxios\s*\.\s*(?:get|post|put|patch|delete|request|create)\b/, ['lib/api-client.ts'])).toEqual([]);
});
