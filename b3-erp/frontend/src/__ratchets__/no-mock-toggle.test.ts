import * as fs from 'fs';
import * as path from 'path';

/**
 * Services used to return built-in mock data unless NEXT_PUBLIC_USE_LIVE_API
 * was set, and no deployment set it, so screens showed invented records.
 * Data comes from the API only; this stops the switch from coming back.
 */
const SRC = path.resolve(__dirname, '..');
const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? e.name === 'node_modules' || e.name === '__ratchets__' ? [] : walk(path.join(dir, e.name))
      : /\.(ts|tsx)$/.test(e.name) ? [path.join(dir, e.name)] : [],
  );

it('no code switches between mock and live data', () => {
  const offenders = walk(SRC).filter((f) => {
    const s = fs.readFileSync(f, 'utf8');
    return /USE_LIVE_API|USE_MOCK_DATA\s*=\s*!/.test(s);
  });
  expect(offenders.map((f) => path.relative(SRC, f))).toEqual([]);
});
