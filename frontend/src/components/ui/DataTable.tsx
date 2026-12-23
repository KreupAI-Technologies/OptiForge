'use client';

import React, { useMemo, useState } from 'react';
import { DataGrid } from '@/components/data-grid';
import { cn } from '@/lib/utils';
import { EmptyState } from './EmptyState';
import { TableSkeleton } from './LoadingState';

export interface Column<T = any> {
  id?: string;
  key?: string; // Alternative to id for backward compatibility
  header?: string | (() => React.ReactNode);
  label?: string; // Alternative to header for backward compatibility
  accessor?: keyof T | ((row: T) => any);
  /** Kept for callers: every column of the shared grid can be sorted. */
  sortable?: boolean;
  width?: string;
  align?: 'left' | 'center' | 'right';
  render?: (value: any, row: T, index: number) => React.ReactNode;
}

export interface DataTableProps<T = any> {
  data: T[];
  columns: Column<T>[];
  loading?: boolean;
  emptyMessage?: string;
  emptyDescription?: string;
  selectable?: boolean;
  onSelectionChange?: (selectedRows: T[]) => void;
  pagination?: {
    enabled: boolean;
    pageSize?: number;
    currentPage?: number;
    onPageChange?: (page: number) => void;
  };
  sorting?: {
    enabled: boolean;
    defaultSort?: { column: string; direction: 'asc' | 'desc' };
  };
  className?: string;
  rowClassName?: string | ((row: T, index: number) => string);
  onRowClick?: (row: T, index: number) => void;
  /** Passed to the grid: see DataGridProps. */
  title?: string;
  search?: boolean;
  importer?: string;
}

const ALIGN = { left: 'text-left', center: 'text-center', right: 'text-right' };

function columnKey<T>(column: Column<T>, index: number): string {
  return column.id || column.key || column.label || (typeof column.header === 'string' ? column.header : `c${index}`);
}

function cellValue<T extends Record<string, any>>(row: T, column: Column<T>): any {
  const accessor = column.accessor ?? column.id ?? column.key;
  if (typeof accessor === 'function') return accessor(row);
  return accessor === undefined ? undefined : row[accessor as keyof T];
}

/** The shared grid for pages that describe their columns as data instead of markup. */
export function DataTable<T extends Record<string, any>>({
  data,
  columns,
  loading = false,
  emptyMessage = 'No data available',
  emptyDescription = 'There are no records to display at this time.',
  selectable = false,
  onSelectionChange,
  pagination,
  sorting,
  className = '',
  rowClassName,
  onRowClick,
  title,
  search,
  importer,
}: DataTableProps<T>) {
  const [selected, setSelected] = useState<Set<T>>(new Set());

  const ordered = useMemo(() => {
    const sort = sorting?.enabled ? sorting.defaultSort : undefined;
    const column = sort && columns.find((c) => (c.id || c.key) === sort.column);
    if (!sort || !column) return data;
    const sign = sort.direction === 'asc' ? 1 : -1;
    return [...data].sort((a, b) => {
      const x = cellValue(a, column);
      const y = cellValue(b, column);
      return x === y ? 0 : x < y ? -sign : sign;
    });
  }, [data, columns, sorting?.enabled, sorting?.defaultSort]);

  if (loading) return <TableSkeleton rows={pagination?.pageSize || 10} />;

  if (data.length === 0 && !importer) {
    return <EmptyState title={emptyMessage} description={emptyDescription} size="sm" />;
  }

  const chosen = ordered.filter((row) => selected.has(row));
  const choose = (rows: T[]) => {
    setSelected(new Set(rows));
    onSelectionChange?.(rows);
  };

  return (
    <DataGrid
      className={className}
      title={title}
      search={search}
      importer={importer}
      emptyText={emptyMessage}
      pageSize={pagination?.enabled ? pagination.pageSize || 10 : undefined}
    >
      <thead>
        <tr>
          {selectable && (
            <th className="w-10">
              <input
                type="checkbox"
                aria-label="Select all"
                checked={chosen.length === ordered.length && ordered.length > 0}
                ref={(input) => {
                  if (input) input.indeterminate = chosen.length > 0 && chosen.length < ordered.length;
                }}
                onChange={(e) => choose(e.target.checked ? ordered : [])}
              />
            </th>
          )}
          {columns.map((column, i) => (
            <th key={columnKey(column, i)} className={cn(ALIGN[column.align ?? 'left'], column.width)}>
              {typeof column.header === 'function' ? column.header() : (column.header ?? column.label)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {ordered.map((row, rowIndex) => (
          <tr
            key={row.id ?? rowIndex}
            className={cn(
              onRowClick && 'cursor-pointer',
              typeof rowClassName === 'function' ? rowClassName(row, rowIndex) : rowClassName,
            )}
            onClick={() => onRowClick?.(row, rowIndex)}
          >
            {selectable && (
              <td onClick={(e) => e.stopPropagation()}>
                <input
                  type="checkbox"
                  aria-label={`Select row ${rowIndex + 1}`}
                  checked={selected.has(row)}
                  onChange={(e) =>
                    choose(e.target.checked ? [...chosen, row] : chosen.filter((r) => r !== row))
                  }
                />
              </td>
            )}
            {columns.map((column, i) => {
              const value = cellValue(row, column);
              return (
                <td key={columnKey(column, i)} className={ALIGN[column.align ?? 'left']}>
                  {column.render ? column.render(value, row, rowIndex) : value}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </DataGrid>
  );
}

export default DataTable;
