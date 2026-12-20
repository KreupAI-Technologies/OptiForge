import * as fs from 'fs';
import * as path from 'path';

/**
 * Code that builds an HTML page as a string (a print window, a downloaded
 * letter) must escape record values: a window opened with window.open('')
 * shares the app's origin, so a stored name like `<img onerror=...>` would
 * run as script. Such files use escapeHtml from lib/html (or a local esc).
 */
const SRC = path.resolve(__dirname, '..');
const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? e.name === 'node_modules' || e.name === '__ratchets__' ? [] : walk(path.join(dir, e.name))
      : /\.(ts|tsx)$/.test(e.name) ? [path.join(dir, e.name)] : [],
  );

it('files that write HTML strings escape their values', () => {
  const offenders = walk(SRC)
    .filter((f) => {
      const s = fs.readFileSync(f, 'utf8');
      const writesHtml = /document\.write\(|text\/html/.test(s) && /<(table|h1|h2|p|td)\b/.test(s);
      const escapes = /from '@\/lib\/html'|const esc\s*=|function esc\(/.test(s);
      return writesHtml && !escapes;
    })
    .map((f) => path.relative(SRC, f));
  expect(offenders).toEqual([]);
});
