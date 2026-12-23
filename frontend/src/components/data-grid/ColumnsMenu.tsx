'use client';

import { useState } from 'react';
import { ArrowDown, ArrowUp, Columns3, GripVertical } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useUserPreferenceOptional } from '@/contexts/UserPreferenceContext';

interface ColumnsMenuProps {
  /** Data columns in the order on screen. */
  columns: { id: string; label: string; visible: boolean }[];
  changed: boolean;
  onMove: (id: string, before: string | null) => void;
  onToggle: (id: string, visible: boolean) => void;
  onReset: () => void;
}

/** Show, hide and reorder columns, by dragging or with the arrow buttons. */
export function ColumnsMenu({ columns, changed, onMove, onToggle, onReset }: ColumnsMenuProps) {
  const [dragged, setDragged] = useState<string | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const prefs = useUserPreferenceOptional();
  const shown = columns.filter((c) => c.visible).length;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="sm" variant="ghost" title="Columns">
          <Columns3 />
          <span className="of-tool-label">Columns</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72">
        <div className="mb-1 flex items-center justify-between px-1">
          <p className="text-xs text-gray-600">Drag to reorder</p>
          <Button size="sm" variant="ghost" disabled={!changed} onClick={onReset}>
            Reset
          </Button>
        </div>
        <ul className="max-h-72 overflow-y-auto">
          {columns.map((c, i) => (
            <li
              key={c.id}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', c.id);
                setDragged(c.id);
              }}
              onDragOver={(e) => {
                if (!dragged) return;
                e.preventDefault();
                setTarget(c.id);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragged && dragged !== c.id) {
                  const down = columns.findIndex((x) => x.id === dragged) < i;
                  onMove(dragged, down ? (columns[i + 1]?.id ?? null) : c.id);
                }
              }}
              onDragEnd={() => {
                setDragged(null);
                setTarget(null);
              }}
              className={`flex items-center gap-1.5 rounded px-1 py-0.5 hover:bg-gray-50 ${
                target === c.id && dragged !== c.id ? 'bg-primary-50' : ''
              }`}
            >
              <GripVertical className="h-3.5 w-3.5 flex-shrink-0 cursor-grab text-gray-400" />
              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={c.visible}
                  disabled={c.visible && shown === 1}
                  onChange={(e) => onToggle(c.id, e.target.checked)}
                />
                <span className="truncate">{c.label}</span>
              </label>
              <button
                type="button"
                aria-label={`Move ${c.label} earlier`}
                disabled={i === 0}
                onClick={() => onMove(c.id, columns[i - 1].id)}
                className="rounded p-1 text-gray-500 hover:bg-gray-200 disabled:opacity-30"
              >
                <ArrowUp className="h-3 w-3" />
              </button>
              <button
                type="button"
                aria-label={`Move ${c.label} later`}
                disabled={i === columns.length - 1}
                onClick={() => onMove(c.id, columns[i + 2]?.id ?? null)}
                className="rounded p-1 text-gray-500 hover:bg-gray-200 disabled:opacity-30"
              >
                <ArrowDown className="h-3 w-3" />
              </button>
            </li>
          ))}
        </ul>
        {prefs && (
          <label className="mt-1 flex items-center gap-2 border-t border-gray-100 px-1 pt-2 text-sm">
            <input
              type="checkbox"
              checked={prefs.preferences.density === 'comfortable'}
              onChange={(e) => {
                prefs.updateAppearance({ density: e.target.checked ? 'comfortable' : 'compact' }).catch(() => {
                  // kept on this device
                });
              }}
            />
            Taller rows in every table
          </label>
        )}
      </PopoverContent>
    </Popover>
  );
}
