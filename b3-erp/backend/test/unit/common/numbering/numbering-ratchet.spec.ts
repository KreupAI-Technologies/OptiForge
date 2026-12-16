import * as fs from 'fs';
import * as path from 'path';

/**
 * Document numbers come from common/numbering (nextDocumentNumber,
 * nextDocumentNumberPrisma, nextSequentialNumber). Counting rows or reading
 * the clock gives duplicates under concurrency and after deletes.
 */
const SRC = path.join(__dirname, '../../../../src');

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return files(p);
    return /\.ts$/.test(e.name) && !/\.spec\.ts$/.test(e.name) ? [p] : [];
  });
}

const rel = (p: string) => path.relative(SRC, p).split(path.sep).join('/');

/** `count + 1` fed into a number, e.g. String(count + 1).padStart(...). */
const COUNT_PLUS_ONE = /\b\w*[cC]ount\s*\+\s*1\b(?![\d.])/;

/** A code like `ABC-${Date.now()}`: unique only per millisecond. */
const CLOCK_CODE = /`[A-Z][A-Z0-9-]*-\$\{Date\.now\(\)/;

/** Reviewed: clock-based identifiers that are not document numbers. */
const CLOCK_ALLOWED: Record<string, string> = {
  'modules/logistics/controllers/gate-pass.controller.ts': 'placeholder shipment reference, not a number series',
  'modules/production/services/automation-workflow.service.ts': 'execution id of an in-process run',
  'modules/production/services/dies-tools.service.ts': 'in-memory tool id',
  'modules/production/services/digital-twin.service.ts': 'simulation run id',
  'modules/project-management/services/emergency-spare.service.ts': 'in-memory request id',
  'modules/project-management/services/ta-settlement.service.ts': 'in-memory claim id',
};

describe('document numbering ratchet', () => {
  const all = files(SRC);

  it('no document number from a row count', () => {
    const offenders = all.flatMap((f) =>
      fs
        .readFileSync(f, 'utf8')
        .split('\n')
        .map((line, i) => ({ line, i }))
        .filter(({ line }) => COUNT_PLUS_ONE.test(line) && /padStart|`[A-Z]|generate\w*\(/.test(line))
        .map(({ i }) => `${rel(f)}:${i + 1}`),
    );
    expect(offenders).toEqual([]);
  });

  it('no document number from the clock', () => {
    const found = all.filter((f) => CLOCK_CODE.test(fs.readFileSync(f, 'utf8'))).map(rel);
    const unreviewed = found.filter((f) => !(f in CLOCK_ALLOWED));
    const stale = Object.keys(CLOCK_ALLOWED).filter((f) => !found.includes(f));
    expect({ unreviewed, stale }).toEqual({ unreviewed: [], stale: [] });
  });
});
