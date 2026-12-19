import * as fs from 'fs';
import * as path from 'path';

/**
 * Pickers used to offer made-up master ids (<option value="PRJ-2025-001">,
 * "WH-001", "PO-2025-001", "E-307"), so a saved record pointed at a project,
 * warehouse, order or person that does not exist. Pickers list real records:
 * components/ui/MasterOptions (WarehouseOptions, ProjectOptions,
 * PurchaseOrderOptions) or a list the screen loads itself.
 */
const SRC = path.resolve(__dirname, '..');
const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? e.name === 'node_modules' || e.name === '__ratchets__' ? [] : walk(path.join(dir, e.name))
      : /\.tsx$/.test(e.name) ? [path.join(dir, e.name)] : [],
  );

const FAKE_ID = /<option value="(?:PRJ|PROJ|EMP|E|CUST|CUS|VEN|VND|SUP|WO|PO|SO|ITM|ITEM|WH|MAC|EQ)-\d/;

it('no picker offers a hard-coded master id', () => {
  const offenders = walk(SRC).filter((f) => FAKE_ID.test(fs.readFileSync(f, 'utf8')));
  expect(offenders.map((f) => path.relative(SRC, f))).toEqual([]);
});
