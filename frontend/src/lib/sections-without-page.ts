import sections from './sections-without-page.json';

/**
 * Addresses such as /production/bom/edit that only hold other pages. The path
 * at the top of a page shows them as text, since a link would lead nowhere.
 * `sections-without-page.test.ts` keeps the list in step with the app folder.
 */
const PLAIN = new Set(sections.filter((s) => !s.includes('[')));
const PATTERNS = sections
  .filter((s) => s.includes('['))
  // A record's address part always holds a digit, unlike the name of a page.
  .map((s) => new RegExp(`^${s.replace(/\[[^\]]+\]/g, '[^/]*\\d[^/]*')}$`));

export const hasPage = (href: string): boolean =>
  !PLAIN.has(href) && !PATTERNS.some((pattern) => pattern.test(href));
