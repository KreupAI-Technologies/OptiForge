import { useCallback, useState } from 'react';
import type { FormEvent } from 'react';

type Bag = Record<string, any>;
type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

const isBag = (v: unknown): v is Bag =>
  typeof v === 'object' && v !== null && !Array.isArray(v) && !(v instanceof Date);

/** Copy of `target` with the value at a dotted path replaced. */
export function setPath<T extends Bag>(target: T, path: string, value: unknown): T {
  const [head, ...rest] = path.split('.');
  const next = rest.length ? setPath(isBag(target[head]) ? target[head] : {}, rest.join('.'), value) : value;
  return { ...target, [head]: next };
}

export function getPath(target: Bag, path: string): unknown {
  return path.split('.').reduce<any>((at, key) => at?.[key], target);
}

/** `saved` laid over `base`, group by group; anything not saved keeps the base value. */
export function withSaved<T extends Bag>(base: T, saved: unknown): T {
  if (!isBag(saved)) return base;
  const out: Bag = { ...base };
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined || value === null) continue;
    out[key] = isBag(value) && isBag(base[key]) ? withSaved(base[key], value) : value;
  }
  return out as T;
}

/** What a form element holds now, in the shape the record keeps it. */
export function fieldValue(el: Field, current: unknown): unknown {
  if (el instanceof HTMLInputElement && el.type === 'checkbox') {
    const option = el.dataset.option;
    if (option === undefined) return el.checked;
    const others = (Array.isArray(current) ? current : []).filter((v) => v !== option);
    return el.checked ? [...others, option] : others;
  }
  if (el.dataset.list !== undefined) return el.value.split(',').map((v) => v.trim()).filter(Boolean);
  if (el.type === 'number') return el.value === '' ? 0 : Number(el.value);
  return el.value;
}

/**
 * State for a large form split over tabs. Each element names its place in the
 * record with `data-field="address.city"` (plus `data-list` for a
 * comma-separated list, `data-option` for one box of a checkbox group), and
 * the element around them all gets `onChange={onFieldChange}`. Typing goes
 * straight into the draft, so it survives switching tabs.
 */
export function useFormDraft<T extends Bag>() {
  const [draft, setDraft] = useState<T | null>(null);
  const onFieldChange = useCallback((e: FormEvent<HTMLElement>) => {
    const el = e.target as Field;
    const path = el.dataset?.field;
    if (!path) return;
    setDraft((d) => {
      const at = (d ?? {}) as T;
      return setPath(at, path, fieldValue(el, getPath(at, path)));
    });
  }, []);
  return { draft, setDraft, onFieldChange };
}

/** The named parts of a draft. */
export function pick<T extends Bag>(draft: T, keys: Array<keyof T>): Partial<T> {
  return Object.fromEntries(keys.filter((k) => draft[k] !== undefined).map((k) => [k, draft[k]])) as Partial<T>;
}
