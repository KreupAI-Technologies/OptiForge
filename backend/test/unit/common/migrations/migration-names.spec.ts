import * as fs from 'fs';
import * as path from 'path';

/**
 * Ratchet: every migration file has a unique timestamp, and its class name
 * (which TypeORM records in typeorm_migrations) ends with that timestamp.
 *
 * TypeORM tracks applied migrations by class name and orders pending ones by
 * timestamp. Two files with the same timestamp are applied in glob (file
 * name) order, which is easy to break by accident, so new duplicates are
 * forbidden.
 *
 * Allow-listed: the pair below already ran on deployed databases under these
 * names. Renaming either would make it run again, so they stay. They touch
 * unrelated tables (cpq_settings vs the ncrs status enum), so their relative
 * order does not matter.
 */
const ALLOWED_DUPLICATE_TIMESTAMPS: Record<string, string[]> = {
  '1797441000000': ['1797441000000-CpqNumberingSchemes.ts', '1797441000000-QualityNcrWorkflow.ts'],
};

const DIR = path.join(__dirname, '../../../../src/database/migrations');

describe('migration names', () => {
  const files = fs
    .readdirSync(DIR)
    .filter((f) => /\.(ts|js)$/.test(f) && !f.endsWith('.d.ts'))
    .sort();

  it('every file is named <timestamp>-<Name> with a class named <Name><timestamp>', () => {
    const bad: string[] = [];
    for (const f of files) {
      const m = /^(\d{13})-([A-Za-z0-9]+)\.(ts|js)$/.exec(f);
      if (!m) {
        bad.push(`${f}: file name is not <13-digit timestamp>-<Name>.ts`);
        continue;
      }
      const src = fs.readFileSync(path.join(DIR, f), 'utf8');
      const cls = /export class (\w+) implements MigrationInterface/.exec(src)?.[1];
      if (!cls || !cls.endsWith(m[1]))
        bad.push(`${f}: class ${cls ?? '(none)'} does not end with ${m[1]}`);
    }
    expect(bad).toEqual([]);
  });

  it('no two migrations share a timestamp (except the allow-listed pair)', () => {
    const byTs = new Map<string, string[]>();
    for (const f of files) {
      const ts = f.split('-')[0];
      byTs.set(ts, [...(byTs.get(ts) ?? []), f]);
    }
    const dupes: Record<string, string[]> = {};
    for (const [ts, fs_] of byTs) if (fs_.length > 1) dupes[ts] = fs_;
    expect(dupes).toEqual(ALLOWED_DUPLICATE_TIMESTAMPS);
  });
});
