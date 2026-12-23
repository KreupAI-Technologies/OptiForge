'use client';

import {
  cloneElement,
  forwardRef,
  useCallback,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
  type TableHTMLAttributes,
} from 'react';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import {
  functionalUpdate,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type ColumnFiltersState,
  type SortingState,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown, Download, Eye, Search, Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { toast } from '@/hooks/use-toast';
import { pageLabel } from '@/lib/page-label';
import { cn } from '@/lib/utils';
import { nodeText } from './cell-text';
import { ColumnFilter } from './ColumnFilter';
import { ColumnsMenu } from './ColumnsMenu';
import { exportCsv, exportExcel, exportPdf, makeDocument, type GridDocument } from './export';
import { parseTable, refit, type GridColumn, type GridRow, type ParsedTable } from './parse';
import { applyOrder, layoutKey, moveId, useGridLayout } from './useGridLayout';
import {
  compareValues,
  describeFilter,
  inferKind,
  isEmptyText,
  isFilterEmpty,
  matchesFilter,
  type ColumnFilter as Filter,
  type ColumnKind,
} from './values';

const PreviewDialog = dynamic(() => import('./PreviewDialog').then((m) => m.PreviewDialog), { ssr: false });
const ImportDialog = dynamic(() => import('./ImportDialog').then((m) => m.ImportDialog), { ssr: false });

export interface DataGridProps extends TableHTMLAttributes<HTMLTableElement> {
  /** Heads exports and prints, and names the files. Defaults to the page's name. */
  title?: string;
  /** Set to false where the page has its own search box for this table. */
  search?: boolean;
  /** Shown when there are no rows and the page shows nothing itself; null for nothing. */
  emptyText?: string | null;
  /** Name of an importer in src/lib/importers.ts: adds the Import button. */
  importer?: string;
  /** Rows per page to start with. */
  pageSize?: number;
  /** Set to false for a table that is part of a document, with no tools around it. */
  tools?: boolean;
}

const PAGE_SIZES = [10, 25, 50, 100];
const DEFAULT_PAGE_SIZE = 25;
/** Below this many rows a search box is more clutter than help. */
const SEARCH_FROM = 8;

/**
 * The app's table. Write ordinary <thead>/<tbody> markup inside it and it adds
 * search, a filter and sorting on every column, column order and visibility,
 * paging, preview, print and PDF/Excel/CSV export, on TanStack Table.
 *
 * It reads the rows from the markup, so they must be plain <tr>/<td> elements,
 * all of them (it does the paging). A table it can't read that way, such as
 * one with merged headings, still gets the look, preview and export.
 */
export const DataGrid = forwardRef<HTMLTableElement, DataGridProps>(function DataGrid(props, ref) {
  const { title, search, emptyText, importer, pageSize, tools, ...tableProps } = props;
  const parsed = parseTable(props.children);
  if (tools === false) {
    return (
      <div className="of-scroll">
        <table {...tableProps} ref={ref} className={cn('of-table', props.className)} />
      </div>
    );
  }
  return parsed ? (
    <ListGrid {...props} parsed={parsed} tableRef={ref} />
  ) : (
    <PlainGrid title={title} importer={importer} tableProps={tableProps} tableRef={ref} />
  );
});

type TableRef = React.ForwardedRef<HTMLTableElement>;

function useTitle(title: string | undefined): string {
  const pathname = usePathname();
  return title ?? pageLabel(pathname);
}

function ListGrid({
  parsed,
  title: givenTitle,
  search,
  emptyText = 'No records.',
  importer,
  pageSize: startPageSize,
  tools: _tools,
  className,
  children: _children,
  tableRef,
  ...tableProps
}: DataGridProps & { parsed: ParsedTable; tableRef: TableRef }) {
  const title = useTitle(givenTitle);
  const pathname = usePathname() ?? '';
  const { columns, rows } = parsed;

  const [layout, setLayout] = useGridLayout(layoutKey(pathname, columns.map((c) => c.id)));
  const [sorting, setSorting] = useState<SortingState>([]);
  const [filters, setFilters] = useState<ColumnFiltersState>([]);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [drag, setDrag] = useState<{ id: string; over?: string; after?: boolean } | null>(null);

  const pageSize = layout.pageSize ?? startPageSize ?? DEFAULT_PAGE_SIZE;

  // Column kinds are worked out when sorting asks for them, once per set of rows.
  const kinds = useRef<{ rows: GridRow[]; map: Map<string, ColumnKind> }>({ rows, map: new Map() });
  kinds.current = { rows, map: new Map() };
  const kindOf = useCallback((column: GridColumn): ColumnKind => {
    const { rows: all, map } = kinds.current;
    let kind = map.get(column.id);
    if (!kind) {
      kind = inferKind(all.map((r) => r.value(column.index)));
      map.set(column.id, kind);
    }
    return kind;
  }, []);

  const signature = columns.map((c) => `${c.id}|${c.label}|${c.role}|${c.sortedByPage}`).join('\n');
  const defs = useMemo<ColumnDef<GridRow>[]>(
    () =>
      columns.map((c) => ({
        id: c.id,
        accessorFn: (row) => row.value(c.index),
        enableSorting: c.role === 'data' && !c.sortedByPage && c.label !== '',
        enableColumnFilter: c.role === 'data',
        enableGlobalFilter: c.role === 'data',
        enableHiding: c.role === 'data',
        sortingFn: (a, b) => {
          const x = a.original.value(c.index);
          const y = b.original.value(c.index);
          return compareValues(x, y, kindOf(c));
        },
        filterFn: (row, _id, filter: Filter) => matchesFilter(row.original.value(c.index), row.original.text(c.index), filter),
      })),
    // The signature covers everything the definitions use from `columns`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [signature, kindOf],
  );

  const dataIds = columns.filter((c) => c.role === 'data').map((c) => c.id);
  const order = applyOrder(dataIds, layout.order);
  const fixed = (role: GridColumn['role']) => columns.filter((c) => c.role === role).map((c) => c.id);

  const table = useReactTable<GridRow>({
    data: rows,
    columns: defs,
    getRowId: (row) => row.key,
    state: {
      sorting,
      columnFilters: filters,
      globalFilter: query.trim().toLowerCase(),
      columnOrder: [...fixed('select'), ...order, ...fixed('actions')],
      columnVisibility: Object.fromEntries(layout.hidden.filter((id) => dataIds.includes(id)).map((id) => [id, false])),
    },
    globalFilterFn: (row, columnId, needle: string) => {
      const c = columns.find((x) => x.id === columnId);
      return !!c && row.original.text(c.index).toLowerCase().includes(needle);
    },
    onSortingChange: (u) => setSorting((s) => functionalUpdate(u, s)),
    onColumnFiltersChange: (u) => {
      setFilters((f) => functionalUpdate(u, f));
      setPage(0);
    },
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  // Empty cells go last whichever way a column is sorted, so this is done here
  // rather than in sortingFn, whose result TanStack flips for descending order.
  const sortColumn = sorting[0] && columns.find((c) => c.id === sorting[0].id);
  const matching = table.getSortedRowModel().rows.map((r) => r.original);
  const sorted = sortColumn
    ? [
        ...matching.filter((r) => !isEmptyText(r.value(sortColumn.index))),
        ...matching.filter((r) => isEmptyText(r.value(sortColumn.index))),
      ]
    : matching;
  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));
  const pageIndex = Math.min(page, pageCount - 1);
  const onPage = sorted.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize);

  const byId = new Map(columns.map((c) => [c.id, c]));
  const visible = table.getVisibleLeafColumns().map((c) => byId.get(c.id)!);
  const visibleIndexes = visible.map((c) => c.index);
  const dataVisible = visible.filter((c) => c.role === 'data' && c.label !== '');
  const activeFilters = filters.filter((f) => byId.has(f.id) && !isFilterEmpty(f.value as Filter));
  const narrowed = activeFilters.length > 0 || query.trim() !== '';

  const setFilter = (id: string, filter: Filter | undefined) =>
    table.getColumn(id)?.setFilterValue(isFilterEmpty(filter) ? undefined : filter);

  const move = (id: string, before: string | null) => setLayout({ order: moveId(order, id, before) });

  const getDocument = (): GridDocument =>
    makeDocument(
      title,
      dataVisible.map((c) => c.label),
      sorted.map((r) => dataVisible.map((c) => r.text(c.index))),
      narrowed
        ? []
        : parsed.foot.map((f) =>
            refit(f, columns.length, dataVisible.map((c) => c.index)).flatMap(({ cell, span }) => [
              cell ? nodeText([cell]) : '',
              ...Array<string>(span - 1).fill(''),
            ]),
          ),
      [
        ...(query.trim() ? [`Search: ${query.trim()}`] : []),
        ...activeFilters.map((f) => `${byId.get(f.id)!.label}: ${describeFilter(f.value as Filter)}`),
      ],
    );

  const showSearch = search !== false && (rows.length >= SEARCH_FROM || query !== '');
  const drop = () => {
    if (drag?.over && drag.over !== drag.id) {
      const at = order.indexOf(drag.over);
      move(drag.id, drag.after ? (order[at + 1] ?? null) : drag.over);
    }
    setDrag(null);
  };

  const header = (c: GridColumn): ReactNode => {
    if (c.role === 'select' && narrowed) {
      // The page's "select all" covers every row it knows of, hidden ones too.
      return cloneElement(
        c.head,
        { key: c.id },
        <input type="checkbox" disabled readOnly checked={false} aria-label="Select all" title="Clear search and filters to select all rows" />,
      );
    }
    if (c.role !== 'data') return cloneElement(c.head, { key: c.id });
    const col = table.getColumn(c.id)!;
    const direction = col.getIsSorted();
    const content = c.head.props.children as ReactNode;
    const dropSide = drag?.over === c.id && drag.id !== c.id ? (drag.after ? 'of-drop-after' : 'of-drop-before') : '';
    return cloneElement(
      c.head,
      {
        key: c.id,
        className: cn(c.head.props.className, dropSide),
        'aria-sort': direction === 'asc' ? 'ascending' : direction === 'desc' ? 'descending' : c.head.props['aria-sort'],
        draggable: true,
        onDragStart: (e: React.DragEvent) => {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', c.id);
          setDrag({ id: c.id });
        },
        onDragOver: (e: React.DragEvent<HTMLElement>) => {
          if (!drag) return;
          e.preventDefault();
          const box = e.currentTarget.getBoundingClientRect();
          const after = e.clientX > box.left + box.width / 2;
          if (drag.over !== c.id || drag.after !== after) setDrag({ ...drag, over: c.id, after });
        },
        onDrop: (e: React.DragEvent) => {
          e.preventDefault();
          drop();
        },
        onDragEnd: () => setDrag(null),
      },
      <span className="of-head">
        {col.getCanSort() ? (
          <button
            type="button"
            className="of-sort"
            onClick={() => setSorting(direction === 'asc' ? [{ id: c.id, desc: true }] : direction ? [] : [{ id: c.id, desc: false }])}
          >
            {content}
            {direction === 'asc' ? <ArrowUp /> : direction === 'desc' ? <ArrowDown /> : <ChevronsUpDown className="of-sort-idle" />}
          </button>
        ) : (
          content
        )}
        {rows.length > 1 && c.label && (
          <ColumnFilter
            label={c.label}
            getValues={() => rows.map((r) => r.value(c.index))}
            filter={col.getFilterValue() as Filter | undefined}
            onChange={(f) => setFilter(c.id, f)}
          />
        )}
      </span>,
    );
  };

  const wideRow = (el: ReactElement<any>, key: string) =>
    cloneElement(
      el,
      { key },
      refit(el, columns.length, visibleIndexes).map(({ cell, span }, i) =>
        cell ? cloneElement(cell, { key: i, colSpan: span }) : <td key={i} colSpan={span} />,
      ),
    );

  const hasRows = rows.length > 0;
  return (
    <div className="of-grid">
      {(hasRows || importer) && (
        <Toolbar getDocument={hasRows ? getDocument : undefined} importer={importer}>
          {showSearch && (
            <label className="relative">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
              <input
                type="search"
                aria-label={`Search ${title}`}
                placeholder="Search in table"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(0);
                }}
                className="h-7 w-48 rounded border border-gray-300 bg-white pl-7 pr-2 text-[13px]"
              />
            </label>
          )}
          {hasRows && (
            <span className="whitespace-nowrap text-xs tabular-nums text-gray-600" aria-live="polite">
              {narrowed ? `${sorted.length} of ${rows.length} rows` : `${rows.length} ${rows.length === 1 ? 'row' : 'rows'}`}
            </span>
          )}
          {activeFilters.map((f) => (
            <span key={f.id} className="of-chip">
              <span className="truncate">
                {byId.get(f.id)!.label}: {describeFilter(f.value as Filter)}
              </span>
              <button type="button" aria-label={`Remove filter on ${byId.get(f.id)!.label}`} onClick={() => setFilter(f.id, undefined)}>
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
          <span className="ml-auto" />
          {hasRows && dataIds.length > 1 && (
            <ColumnsMenu
              columns={order.map((id) => ({ id, label: byId.get(id)!.label || id, visible: !layout.hidden.includes(id) }))}
              changed={layout.order.length > 0 || layout.hidden.length > 0}
              onMove={move}
              onToggle={(id, show) =>
                setLayout({ hidden: show ? layout.hidden.filter((h) => h !== id) : [...layout.hidden, id] })
              }
              onReset={() => setLayout({ order: [], hidden: [] })}
            />
          )}
        </Toolbar>
      )}

      <div className="of-scroll">
        <table {...tableProps} ref={tableRef} className={cn('of-table', className)}>
          {parsed.before}
          <thead {...parsed.headProps}>
            <tr {...parsed.headRowProps}>{visible.map(header)}</tr>
          </thead>
          <tbody {...parsed.bodyProps}>
            {parsed.messages.map((m, i) => wideRow(m, `message-${i}`))}
            {onPage.flatMap((r) => [
              cloneElement(
                r.el,
                { key: r.key },
                visible.map((c) => {
                  const cell = r.cells[c.index];
                  return cloneElement(cell, {
                    key: c.id,
                    className: c.role === 'data' && r.unbroken(c.index) ? cn(cell.props.className, 'of-nowrap') : cell.props.className,
                  });
                }),
              ),
              ...r.details.map((d, i) => wideRow(d, `${r.key}-detail-${i}`)),
            ])}
            {hasRows && sorted.length === 0 && (
              <tr>
                <td colSpan={visible.length} className="of-empty">
                  No rows match.{' '}
                  <button
                    type="button"
                    className="text-primary-700 hover:underline"
                    onClick={() => {
                      setFilters([]);
                      setQuery('');
                    }}
                  >
                    Clear search and filters
                  </button>
                </td>
              </tr>
            )}
            {!hasRows && parsed.messages.length === 0 && emptyText && (
              <tr>
                <td colSpan={visible.length} className="of-empty">
                  {emptyText}
                </td>
              </tr>
            )}
          </tbody>
          {/* The totals are the page's, over all rows: they would be wrong under a narrowed list. */}
          {!narrowed && parsed.foot.length > 0 && <tfoot {...parsed.footProps}>{parsed.foot.map((f, i) => wideRow(f, `foot-${i}`))}</tfoot>}
        </table>
      </div>

      {sorted.length > Math.min(pageSize, startPageSize ?? DEFAULT_PAGE_SIZE) && (
        <div className="of-pager">
          <label className="flex items-center gap-1.5">
            Rows per page
            <select
              value={pageSize}
              onChange={(e) => {
                setLayout({ pageSize: Number(e.target.value) });
                setPage(0);
              }}
              className="h-7 rounded border border-gray-300 px-1"
            >
              {Array.from(new Set([...PAGE_SIZES, pageSize]))
                .sort((a, b) => a - b)
                .map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
            </select>
          </label>
          <span className="ml-auto tabular-nums">
            {pageIndex * pageSize + 1}–{Math.min((pageIndex + 1) * pageSize, sorted.length)} of {sorted.length}
          </span>
          <Button size="sm" variant="outline" aria-label="Previous page" disabled={pageIndex === 0} onClick={() => setPage(pageIndex - 1)}>
            <ChevronLeft />
          </Button>
          <Button size="sm" variant="outline" aria-label="Next page" disabled={pageIndex >= pageCount - 1} onClick={() => setPage(pageIndex + 1)}>
            <ChevronRight />
          </Button>
        </div>
      )}
    </div>
  );
}

/** For a table whose markup can't be taken apart: exports read what is on screen. */
function PlainGrid({
  title: givenTitle,
  importer,
  tableProps,
  tableRef,
}: {
  title?: string;
  importer?: string;
  tableProps: TableHTMLAttributes<HTMLTableElement>;
  tableRef: TableRef;
}) {
  const title = useTitle(givenTitle);
  const own = useRef<HTMLTableElement | null>(null);

  const getDocument = (): GridDocument => {
    const read = (row: HTMLTableRowElement) =>
      Array.from(row.cells).flatMap((cell) => [
        cell.innerText.replace(/\s*\n\s*/g, ' · ').trim(),
        ...Array<string>(Math.max(0, cell.colSpan - 1)).fill(''),
      ]);
    const all = Array.from(own.current?.rows ?? []);
    const body = all.filter((r) => r.parentElement?.tagName === 'TBODY').map(read);
    const foot = all.filter((r) => r.parentElement?.tagName === 'TFOOT').map(read);
    const heads = all.filter((r) => r.parentElement?.tagName === 'THEAD').map(read);
    const width = Math.max(0, ...[...heads, ...body].map((r) => r.length));
    const labels = heads.length ? heads[heads.length - 1] : [];
    // With two heading rows the upper one is kept as the first line of the body.
    return makeDocument(title, Array.from({ length: width }, (_, i) => labels[i] ?? ''), [...heads.slice(0, -1), ...body], foot);
  };

  return (
    <div className="of-grid">
      <Toolbar getDocument={getDocument} importer={importer}>
        <span className="ml-auto" />
      </Toolbar>
      <div className="of-scroll">
        <table
          {...tableProps}
          ref={(el) => {
            own.current = el;
            if (typeof tableRef === 'function') tableRef(el);
            else if (tableRef) tableRef.current = el;
          }}
          className={cn('of-table', tableProps.className)}
        />
      </div>
    </div>
  );
}

function Toolbar({
  children,
  getDocument,
  importer,
}: {
  children?: ReactNode;
  getDocument?: () => GridDocument;
  importer?: string;
}) {
  const [preview, setPreview] = useState<GridDocument | null>(null);
  const [importing, setImporting] = useState(false);

  const fail = (message: string) => toast({ title: 'Export failed', description: message, variant: 'destructive' });
  const run = (job: (doc: GridDocument) => void | Promise<void>) => {
    if (!getDocument) return;
    Promise.resolve()
      .then(() => job(getDocument()))
      .catch((e) => fail(e instanceof Error ? e.message : 'The file could not be made.'));
  };

  return (
    <div className="of-toolbar">
      {children}
      {importer && (
        <Button type="button" size="sm" variant="ghost" title="Import from Excel or CSV" onClick={() => setImporting(true)}>
          <Upload />
          <span className="of-tool-label">Import</span>
        </Button>
      )}
      {getDocument && (
        <>
          <Button type="button" size="sm" variant="ghost" title="Preview and print" onClick={() => setPreview(getDocument())}>
            <Eye />
            <span className="of-tool-label">Preview</span>
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" size="sm" variant="ghost" title="Export">
                <Download />
                <span className="of-tool-label">Export</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="z-[70]">
              <DropdownMenuItem onSelect={() => run(exportExcel)}>Excel (.xlsx)</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => run(exportCsv)}>CSV</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => run((doc) => exportPdf(doc))}>PDF</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      )}
      {preview && <PreviewDialog doc={preview} onClose={() => setPreview(null)} onError={fail} />}
      {importing && importer && <ImportDialog importer={importer} onClose={() => setImporting(false)} />}
    </div>
  );
}
