import { readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { hasPage } from './sections-without-page';
import sections from './sections-without-page.json';

/** Addresses above a page that have no page of their own, read from the app folder. */
function sectionsWithoutPage(): string[] {
  const pages = new Set<string>();
  const above = new Set<string>();
  for (const file of readdirSync(join(__dirname, '../app'), { recursive: true }) as string[]) {
    if (!/(^|\/)page\.tsx?$/.test(file)) continue;
    const parts = file.split('/').slice(0, -1).filter((part) => !/^\(.*\)$/.test(part));
    pages.add(`/${parts.join('/')}`);
    parts.slice(1).forEach((_, i) => above.add(`/${parts.slice(0, i + 1).join('/')}`));
  }
  return [...above].filter((address) => !pages.has(address)).sort();
}

describe('sections without a page', () => {
  it('match the app folder (after adding or moving a page: UPDATE_SECTIONS=1 npx jest sections-without-page)', () => {
    const now = sectionsWithoutPage();
    if (process.env.UPDATE_SECTIONS) {
      writeFileSync(join(__dirname, 'sections-without-page.json'), `${JSON.stringify(now, null, 2)}\n`);
      return;
    }
    expect(sections).toEqual(now);
  });

  it('are told from pages', () => {
    expect(hasPage('/production/bom')).toBe(true);
    expect(hasPage('/production/bom/edit')).toBe(false);
    expect(hasPage('/project-management/4ea76f58-b8b6-4134-8c85-e452e8e7ddf4')).toBe(false);
    expect(hasPage('/project-management/create-enhanced')).toBe(true);
  });
});
