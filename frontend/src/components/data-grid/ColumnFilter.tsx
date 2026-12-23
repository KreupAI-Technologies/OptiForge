'use client';

import { useMemo, useState } from 'react';
import { ListFilter } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { inferKind, isEmptyText, isFilterEmpty, type ColumnFilter as Filter } from './values';

interface ColumnFilterProps {
  label: string;
  /** Every row's value in this column; read only while the panel is open. */
  getValues: () => string[];
  filter: Filter | undefined;
  onChange: (filter: Filter | undefined) => void;
}

const FIELD = 'h-8 w-full rounded border border-gray-300 px-2 text-sm font-normal';

export function ColumnFilter(props: ColumnFilterProps) {
  const [open, setOpen] = useState(false);
  const active = !isFilterEmpty(props.filter);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Filter ${props.label}`}
          title={`Filter ${props.label}`}
          className={`of-filter ${active ? 'of-filter-on' : ''}`}
        >
          <ListFilter className="h-3 w-3" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-60 normal-case">
        <FilterForm {...props} />
      </PopoverContent>
    </Popover>
  );
}

function FilterForm({ label, getValues, filter, onChange }: ColumnFilterProps) {
  const values = useMemo(getValues, [getValues]);
  const kind = useMemo(() => filter?.kind ?? inferKind(values), [filter?.kind, values]);

  const num = (text: string) => (text.trim() === '' || Number.isNaN(Number(text)) ? undefined : Number(text));

  let body: React.ReactNode;
  if (kind === 'number') {
    const f = filter?.kind === 'number' ? filter : { kind: 'number' as const };
    body = (
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs text-gray-600">
          At least
          <input
            type="number"
            className={FIELD}
            value={f.min ?? ''}
            onChange={(e) => onChange({ ...f, min: num(e.target.value) })}
          />
        </label>
        <label className="text-xs text-gray-600">
          At most
          <input
            type="number"
            className={FIELD}
            value={f.max ?? ''}
            onChange={(e) => onChange({ ...f, max: num(e.target.value) })}
          />
        </label>
      </div>
    );
  } else if (kind === 'date') {
    const f = filter?.kind === 'date' ? filter : { kind: 'date' as const };
    body = (
      <div className="space-y-2">
        <label className="block text-xs text-gray-600">
          From
          <input
            type="date"
            className={FIELD}
            value={f.from ?? ''}
            onChange={(e) => onChange({ ...f, from: e.target.value || undefined })}
          />
        </label>
        <label className="block text-xs text-gray-600">
          To
          <input
            type="date"
            className={FIELD}
            value={f.to ?? ''}
            onChange={(e) => onChange({ ...f, to: e.target.value || undefined })}
          />
        </label>
      </div>
    );
  } else if (kind === 'choice') {
    const chosen = filter?.kind === 'choice' ? filter.values : [];
    const counts = new Map<string, number>();
    values.forEach((v) => {
      const key = isEmptyText(v) ? '' : v;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    });
    const options = Array.from(counts).sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));
    body = (
      <div className="max-h-60 overflow-y-auto">
        {options.map(([value, count]) => (
          <label key={value} className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 hover:bg-gray-50">
            <input
              type="checkbox"
              checked={chosen.includes(value)}
              onChange={(e) =>
                onChange({
                  kind: 'choice',
                  values: e.target.checked ? [...chosen, value] : chosen.filter((v) => v !== value),
                })
              }
            />
            <span className="min-w-0 flex-1 truncate text-sm font-normal">{value || '(empty)'}</span>
            <span className="text-xs tabular-nums text-gray-500">{count}</span>
          </label>
        ))}
      </div>
    );
  } else {
    body = (
      <label className="block text-xs text-gray-600">
        Contains
        <input
          type="text"
          autoFocus
          className={FIELD}
          value={filter?.kind === 'text' ? filter.text : ''}
          onChange={(e) => onChange({ kind: 'text', text: e.target.value })}
        />
      </label>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="truncate text-xs font-medium text-gray-900">{label}</p>
        <Button size="sm" variant="ghost" disabled={isFilterEmpty(filter)} onClick={() => onChange(undefined)}>
          Clear
        </Button>
      </div>
      {body}
    </div>
  );
}
