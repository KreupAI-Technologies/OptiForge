/**
 * @jest-environment node
 *
 * Ratchet: no new button or form may fake its work (GAP-23).
 * A handler that only console.logs or alerts "saved/sent/…" must call the API
 * (or be removed). Known ones are listed in dead-actions-baseline.json; the
 * list may only shrink. After wiring a handler, regenerate the baseline with
 *   UPDATE_DEAD_ACTIONS=1 npx jest src/__ratchets__
 */
import * as fs from 'fs';
import * as path from 'path';
import { countByFile, findDeadActions } from './dead-actions';

const SRC = path.resolve(__dirname, '..');
const BASELINE = path.join(__dirname, 'dead-actions-baseline.json');

describe('dead UI actions ratchet', () => {
  const actions = findDeadActions(SRC);
  const current = countByFile(actions);

  if (process.env.UPDATE_DEAD_ACTIONS === '1') {
    fs.writeFileSync(BASELINE, JSON.stringify(current, null, 2) + '\n');
  }
  const baseline: Record<string, number> = JSON.parse(fs.readFileSync(BASELINE, 'utf8'));

  it('adds no new fake handlers', () => {
    const grown = Object.entries(current)
      .filter(([file, n]) => n > (baseline[file] ?? 0))
      .map(([file]) =>
        actions
          .filter((a) => a.file === file)
          .map((a) => `${a.file}:${a.line} ${a.handler}`)
          .join('\n'),
      );
    expect(grown).toEqual([]);
  });

  it('baseline is tight (shrink it after wiring handlers)', () => {
    const stale = Object.entries(baseline)
      .filter(([file, n]) => (current[file] ?? 0) < n)
      .map(([file, n]) => `${file}: baseline ${n}, now ${current[file] ?? 0}`);
    expect(stale).toEqual([]);
  });

  it('detects a fake handler', () => {
    const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'dead-'));
    fs.writeFileSync(
      path.join(dir, 'x.tsx'),
      "const handleSave = () => { console.log('Saving', data); onClose(); };\n" +
        'const handleReal = async () => { await api.save(data); };\n',
    );
    expect(findDeadActions(dir).map((a) => a.handler)).toEqual(['handleSave']);
  });
});
