import * as fs from 'fs';
import * as path from 'path';

/**
 * Screens used to send x-company-id with made-up values ('test',
 * 'company-1'), which the API refuses for system admins. The server resolves
 * the company: the user's own, or the one a system admin picked
 * (components/layout/CompanySwitcher). Nothing in the app sends the header.
 */
const SRC = path.resolve(__dirname, '..');
const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? e.name === 'node_modules' || e.name === '__ratchets__' ? [] : walk(path.join(dir, e.name))
      : /\.(ts|tsx)$/.test(e.name) ? [path.join(dir, e.name)] : [],
  );

it('no code sends an x-company-id header', () => {
  const offenders = walk(SRC).filter((f) => /['"`]x-company-id['"`]\s*:/i.test(fs.readFileSync(f, 'utf8')));
  expect(offenders.map((f) => path.relative(SRC, f))).toEqual([]);
});
