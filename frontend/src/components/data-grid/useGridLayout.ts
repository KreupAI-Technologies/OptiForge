import { useCallback, useEffect, useState } from 'react';

export interface GridLayout {
  /** Data columns, first to last. Columns added to the page later go to the end. */
  order: string[];
  hidden: string[];
  pageSize?: number;
}

const EMPTY: GridLayout = { order: [], hidden: [] };

/** One key per table: the page's address without record ids, plus its headings. */
export function layoutKey(pathname: string, columnIds: string[]): string {
  const page = pathname
    .split('/')
    .map((s) => (/\d/.test(s) ? ':id' : s))
    .join('/');
  return `of-grid:${page}:${columnIds.join(',')}`;
}

function read(key: string): GridLayout {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (v && Array.isArray(v.order) && Array.isArray(v.hidden)) return v;
  } catch {
    // unreadable: use the page's own layout
  }
  return EMPTY;
}

/** A table's column order, hidden columns and page size, remembered on this device. */
export function useGridLayout(key: string): [GridLayout, (change: Partial<GridLayout>) => void] {
  const [layout, setLayout] = useState<GridLayout>(EMPTY);

  useEffect(() => setLayout(read(key)), [key]);

  const update = useCallback(
    (change: Partial<GridLayout>) => {
      setLayout((current) => {
        const next = { ...current, ...change };
        try {
          localStorage.setItem(key, JSON.stringify(next));
        } catch {
          // storage blocked: the change lasts until the page closes
        }
        return next;
      });
    },
    [key],
  );

  return [layout, update];
}

export function applyOrder(ids: string[], order: string[]): string[] {
  const known = order.filter((id) => ids.includes(id));
  return [...known, ...ids.filter((id) => !known.includes(id))];
}

/** Moves `id` in front of `before` (or to the end when null). */
export function moveId(ids: string[], id: string, before: string | null): string[] {
  if (id === before) return ids;
  const rest = ids.filter((x) => x !== id);
  const at = before === null ? rest.length : rest.indexOf(before);
  rest.splice(at < 0 ? rest.length : at, 0, id);
  return rest;
}
