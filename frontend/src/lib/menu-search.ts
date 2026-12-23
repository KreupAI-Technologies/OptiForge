import type { MenuItem, SubMenuItem } from '@/components/Sidebar';

export interface PageHit {
  name: string;
  href: string;
  /** Menu path that leads to the page, such as "Sales › Orders". */
  path: string;
}

/** Pages of the menu whose name, path or description has every word of the query; name matches come first. */
export function searchPages(
  items: (MenuItem | SubMenuItem)[],
  query: string,
  allowed: (permission?: string) => boolean = () => true,
  limit = 8,
): PageHit[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const found = new Map<string, PageHit & { rank: number }>();
  const visit = (list: (MenuItem | SubMenuItem)[], parents: string[]) => {
    for (const item of list) {
      if (!allowed(item.permission)) continue;
      const path = parents.join(' › ');
      const name = item.name.toLowerCase();
      const all = `${name} ${path} ${item.description ?? ''}`.toLowerCase();
      // A group heading has '#' for an address and opens nothing.
      if (item.href?.startsWith('/') && words.every((w) => all.includes(w))) {
        const rank = name.startsWith(words.join(' ')) ? 0 : words.every((w) => name.includes(w)) ? 1 : 2;
        const known = found.get(item.href);
        if (!known || rank < known.rank) found.set(item.href, { name: item.name, href: item.href, path, rank });
      }
      if (item.subItems) visit(item.subItems, [...parents, item.name]);
    }
  };
  visit(items, []);
  return [...found.values()]
    .sort((a, b) => a.rank - b.rank)
    .slice(0, limit)
    .map(({ name, href, path }) => ({ name, href, path }));
}

/** Every address in the menu. */
export function menuHrefs(items: (MenuItem | SubMenuItem)[]): string[] {
  return items.flatMap((item) => [...(item.href?.startsWith('/') ? [item.href] : []), ...menuHrefs(item.subItems ?? [])]);
}

/** The menu address that is the page itself, or else the nearest one above it. */
export function closestHref(hrefs: string[], pathname: string | null | undefined): string | undefined {
  if (!pathname) return undefined;
  return hrefs
    .filter((href) => pathname === href || pathname.startsWith(`${href}/`))
    .reduce<string | undefined>((best, href) => (best && best.length >= href.length ? best : href), undefined);
}
