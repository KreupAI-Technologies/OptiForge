/**
 * @jest-environment node
 *
 * Ratchet: no new button may do nothing or fake its work (GAP-23).
 * - fake handlers: only console.log or alert "saved/sent/…", no API call;
 * - dead buttons: no onClick, not a submit button, not a link or trigger;
 * - local-only saves: a save/create/delete/approve handler that only rewrites
 *   the page's own list state (lost on reload).
 * Known ones are listed in the baseline JSON files, which may only shrink.
 * After wiring or removing some, regenerate the baselines with
 *   UPDATE_DEAD_ACTIONS=1 npx jest src/__ratchets__
 */
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { countByFile, DeadAction, findDeadActions, findDeadButtons, findLocalOnlySaves } from './dead-actions';

const SRC = path.resolve(__dirname, '..');


function ratchet(name: string, baselineFile: string, actions: DeadAction[]) {
  describe(name, () => {
    const current = countByFile(actions);
    const file = path.join(__dirname, baselineFile);
    if (process.env.UPDATE_DEAD_ACTIONS === '1') {
      fs.writeFileSync(file, JSON.stringify(current, null, 2) + '\n');
    }
    const baseline: Record<string, number> = JSON.parse(fs.readFileSync(file, 'utf8'));

    it('adds none', () => {
      const grown = Object.entries(current)
        .filter(([f, n]) => n > (baseline[f] ?? 0))
        .map(([f]) =>
          actions
            .filter((a) => a.file === f)
            .map((a) => `${a.file}:${a.line} ${a.handler}`)
            .join('\n'),
        );
      expect(grown).toEqual([]);
    });

    it('baseline is tight (shrink it after wiring)', () => {
      const stale = Object.entries(baseline)
        .filter(([f, n]) => (current[f] ?? 0) < n)
        .map(([f, n]) => `${f}: baseline ${n}, now ${current[f] ?? 0}`);
      expect(stale).toEqual([]);
    });
  });
}

ratchet('fake UI handlers', 'dead-actions-baseline.json', findDeadActions(SRC));
ratchet('buttons with no behaviour', 'dead-buttons-baseline.json', findDeadButtons(SRC));
ratchet('record saves that only change page state', 'local-saves-baseline.json', findLocalOnlySaves(SRC));

describe('detectors', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dead-'));
  fs.writeFileSync(
    path.join(dir, 'x.tsx'),
    "const handleSave = () => { console.log('Saving', data); onClose(); };\n" +
      'const handleReal = async () => { await api.save(data); };\n' +
      'const A = () => (<div>\n' +
      '  <button className="x">Export</button>\n' +
      '  <button onClick={go}>Go</button>\n' +
      '  <Link href="/a"><button>Open</button></Link>\n' +
      '  <form onSubmit={save}><button>Save</button></form>\n' +
      '  <Button disabled>Soon</Button>\n' +
      '</div>);\n',
  );

  it('finds a fake handler', () => {
    expect(findDeadActions(dir).map((a) => a.handler)).toEqual(['handleSave']);
  });

  it('finds a record save that only changes page state', () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'local-'));
    fs.writeFileSync(
      path.join(d, 'y.tsx'),
      'const handleSavePlan = () => { setPlans([...plans, plan]); toast({ title: "Saved" }); };\n' +
        'const handleDeletePlan = async (id) => { await api.remove(id); setPlans(plans.filter((p) => p.id !== id)); };\n' +
        'const handleAddItem = () => { setItems([...items, blank]); };\n' +
        'const handleSaveModal = (d) => { onSave(d); setRows(rows.map((r) => r)); };\n',
    );
    expect(findLocalOnlySaves(d).map((a) => a.handler)).toEqual(['handleSavePlan']);
  });

  it('finds a button that does nothing', () => {
    expect(findDeadButtons(dir).map((a) => a.handler)).toEqual(['<button> Export']);
  });
});
