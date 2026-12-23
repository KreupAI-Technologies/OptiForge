import fs from 'fs';
import path from 'path';
import { checkRows, matchHeadings } from '@/components/data-grid/import-rows';
import { importers } from './importers';

const SRC = path.join(__dirname, '..');

function* sources(dir: string): Generator<string> {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) yield* sources(path.join(dir, e.name));
    else if (e.name.endsWith('.tsx') && !/\.(spec|test)\./.test(e.name)) yield path.join(dir, e.name);
  }
}

describe('importers', () => {
  const used = new Set<string>();
  for (const file of sources(SRC)) {
    for (const m of fs.readFileSync(file, 'utf8').matchAll(/<Data(?:Grid|Table)\s+importer="([^"]+)"/g)) used.add(m[1]);
  }

  it('exist for every table that names one, and every one is used', () => {
    expect([...used].sort()).toEqual(Object.keys(importers).sort());
  });

  it.each(Object.entries(importers))('%s: the template file imports without problems', (_name, { fields }) => {
    const headings = fields.map((f) => f.label);
    expect(new Set(headings).size).toBe(headings.length);
    const row = Object.fromEntries(fields.map((f) => [f.label, f.example ?? f.choices?.[0] ?? (f.required ? 'x' : '')]));
    const mapping = matchHeadings(fields, headings);
    fields.forEach((f) => expect(mapping[f.key]).toBe(f.label));
    expect(checkRows(fields, mapping, [row])[0].problems).toEqual([]);
  });
});
