import { Children, Fragment, isValidElement, type ReactElement, type ReactNode } from 'react';
import {
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table-parts';
import { nodeLines, nodeText } from './cell-text';

/** Reads ordinary <thead>/<tbody> JSX into columns and rows the grid can work with. */

type El = ReactElement<any>;

export interface GridColumn {
  id: string;
  label: string;
  /** Position in the page's own markup. */
  index: number;
  head: El;
  /** Tick boxes stay first and action buttons last; neither is data. */
  role: 'data' | 'select' | 'actions';
  /** The page sorts this column itself (its heading has a click handler). */
  sortedByPage: boolean;
}

export interface GridRow {
  key: string;
  el: El;
  cells: El[];
  /** Full-width rows that belong under this one, such as an opened detail. */
  details: El[];
  text: (index: number) => string;
  value: (index: number) => string;
  /** Short texts with a hyphenated number in them, a date or a document number, stay on one line. */
  unbroken: (index: number) => boolean;
}

export interface ParsedTable {
  before: ReactNode[];
  headProps: any;
  headRowProps: any;
  bodyProps: any;
  columns: GridColumn[];
  rows: GridRow[];
  /** Rows shown when there is no data: "Loading…", "No orders yet". */
  messages: El[];
  footProps: any;
  foot: El[];
}

const SECTION = new Map<unknown, 'thead' | 'tbody' | 'tfoot' | 'tr' | 'th' | 'td'>([
  ['thead', 'thead'], ['tbody', 'tbody'], ['tfoot', 'tfoot'], ['tr', 'tr'], ['th', 'th'], ['td', 'td'],
  [TableHeader, 'thead'], [TableBody, 'tbody'], [TableFooter, 'tfoot'],
  [TableRow, 'tr'], [TableHead, 'th'], [TableCell, 'td'],
]);

export function partOf(el: El) {
  return SECTION.get(el.type);
}

/** Direct children with fragments and arrays opened up. Keys stay unique and stable. */
export function flatten(children: ReactNode, prefix = ''): { key: string; node: ReactNode }[] {
  const out: { key: string; node: ReactNode }[] = [];
  Children.toArray(children).forEach((node) => {
    if (typeof node === 'string' && !node.trim()) return;
    const key = prefix + (isValidElement(node) ? String(node.key) : String(out.length));
    if (isValidElement(node) && node.type === Fragment) out.push(...flatten((node as El).props.children, `${key}/`));
    else out.push({ key, node });
  });
  return out;
}

function rowsOf(section: El | undefined): { key: string; el: El }[] | null {
  if (!section) return [];
  const rows: { key: string; el: El }[] = [];
  for (const { key, node } of flatten(section.props.children)) {
    if (!isValidElement(node) || partOf(node as El) !== 'tr') return null;
    rows.push({ key, el: node as El });
  }
  return rows;
}

function cellsOf(row: El): El[] | null {
  const cells: El[] = [];
  for (const { node } of flatten(row.props.children)) {
    if (!isValidElement(node)) return null;
    const part = partOf(node as El);
    if (part !== 'td' && part !== 'th') return null;
    cells.push(node as El);
  }
  return cells;
}

function hasProp(node: ReactNode, test: (el: El) => boolean): boolean {
  let found = false;
  Children.forEach(node, (child) => {
    if (found || !isValidElement(child)) return;
    const el = child as El;
    if (test(el)) found = true;
    else if (typeof el.props.children !== 'function') found = hasProp(el.props.children, test);
  });
  return found;
}

const isTick = (el: El) => el.type === 'input' && el.props.type === 'checkbox';
const isClickable = (el: El) => typeof el.props.onClick === 'function';
const ACTIONS = /^(quick )?(actions?|options|manage|operations?)$/i;

/** Null when the table isn't a plain list (merged headings, rows drawn by a component, ...). */
export function parseTable(children: ReactNode): ParsedTable | null {
  const before: ReactNode[] = [];
  let thead: El | undefined;
  let tbody: El | undefined;
  let tfoot: El | undefined;
  for (const { node } of flatten(children)) {
    const part = isValidElement(node) ? partOf(node as El) : undefined;
    if (part === 'thead' && !thead) thead = node as El;
    else if (part === 'tbody' && !tbody) tbody = node as El;
    else if (part === 'tfoot' && !tfoot) tfoot = node as El;
    else if (part || !isValidElement(node)) return null;
    else before.push(node);
  }
  if (!thead || !tbody) return null;

  const headRows = rowsOf(thead);
  const bodyRows = rowsOf(tbody);
  const footRows = rowsOf(tfoot);
  if (!headRows || headRows.length !== 1 || !bodyRows || !footRows) return null;
  const headCells = cellsOf(headRows[0].el);
  if (!headCells?.length || headCells.some((c) => Number(c.props.colSpan ?? 1) > 1)) return null;

  const seen = new Map<string, number>();
  const columns = headCells.map((head, index): GridColumn => {
    const label = nodeText(head).replace(/\s*[↑↓⇅▲▼]\s*$/, '');
    const base = label.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || `column-${index}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    const ticks = hasProp(head, isTick);
    const last = index === headCells.length - 1;
    return {
      id: n ? `${base}-${n + 1}` : base,
      label,
      index,
      head,
      role: ticks ? 'select' : ACTIONS.test(label) || (last && !label) ? 'actions' : 'data',
      sortedByPage: !ticks && hasProp([head], isClickable),
    };
  });

  const rows: GridRow[] = [];
  const messages: El[] = [];
  for (const { key, el } of bodyRows) {
    const cells = cellsOf(el);
    if (!cells || cells.some((c) => Number(c.props.rowSpan ?? 1) > 1)) return null;
    const isData = cells.length === columns.length && cells.every((c) => Number(c.props.colSpan ?? 1) === 1);
    if (isData) {
      const lines: (string[] | undefined)[] = [];
      const read = (i: number) => (lines[i] ??= nodeLines([cells[i]]));
      rows.push({
        key,
        el,
        cells,
        details: [],
        text: (i) => read(i).join(' · '),
        value: (i) => read(i)[0] ?? '',
        unbroken: (i) => read(i).every((l) => l.length <= 24) && read(i).some((l) => /\w-\d/.test(l)),
      });
    } else if (rows.length) {
      // A short row that isn't one wide cell would be a layout we can't reorder.
      if (cells.length > 1 && cells.reduce((n, c) => n + Number(c.props.colSpan ?? 1), 0) !== columns.length) return null;
      rows[rows.length - 1].details.push(el);
    } else {
      messages.push(el);
    }
  }

  return {
    before,
    headProps: thead.props,
    headRowProps: headRows[0].el.props,
    bodyProps: tbody.props,
    columns,
    rows,
    messages,
    footProps: tfoot?.props ?? {},
    foot: footRows.map((r) => r.el),
  };
}

/**
 * The cells of a row with merged cells (a total line), refitted to the columns
 * on show. `visible` is a list of original column positions.
 */
export function refit(row: El, columnCount: number, visible: number[]): { cell: El | null; span: number }[] {
  const cells = cellsOf(row) ?? [];
  if (cells.length === 1 && Number(cells[0].props.colSpan ?? 1) >= columnCount) {
    return [{ cell: cells[0], span: visible.length }];
  }
  const owner: number[] = [];
  cells.forEach((c, i) => {
    for (let n = Number(c.props.colSpan ?? 1); n > 0; n--) owner.push(i);
  });
  const out: { cell: El | null; span: number; from: number }[] = [];
  const used = new Set<number>();
  for (const col of visible) {
    const o = owner[col];
    const prev = out[out.length - 1];
    if (o === undefined) out.push({ cell: null, span: 1, from: -1 });
    else if (prev && prev.from === o) prev.span += 1;
    else if (used.has(o)) out.push({ cell: null, span: 1, from: -1 });
    else {
      used.add(o);
      out.push({ cell: cells[o], span: 1, from: o });
    }
  }
  return out;
}
