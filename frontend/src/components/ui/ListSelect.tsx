'use client';

import { Children, isValidElement, useEffect, useRef } from 'react';
import type { ChangeEvent, ComponentPropsWithRef, ReactNode } from 'react';
import { startOf, useOptionList } from '@/lib/option-lists';

const isEmpty = (value: unknown) => value === undefined || value === null || value === '' || Number.isNaN(value);

const ownValues = (children: ReactNode): string[] =>
  Children.toArray(children).flatMap((child) => {
    if (!isValidElement<{ value?: unknown; children?: ReactNode }>(child)) return [];
    return child.type === 'option' ? [String(child.props.value ?? child.props.children ?? '')] : ownValues(child.props.children);
  });

/**
 * A change event for `value`. Its target is a copy of the select: a form may read
 * the event only when it renders, and React has reset the real one by then.
 */
function changeTo(node: HTMLSelectElement, value: string): ChangeEvent<HTMLSelectElement> {
  const target = node.cloneNode(true) as HTMLSelectElement;
  target.value = value;
  const nothing = () => undefined;
  return {
    type: 'change',
    target,
    currentTarget: target,
    preventDefault: nothing,
    stopPropagation: nothing,
    persist: nothing,
  } as unknown as ChangeEvent<HTMLSelectElement>;
}

type ListSelectProps = Omit<ComponentPropsWithRef<'select'>, 'multiple'> & {
  /** Key of the dropdown list, as shown on Common masters > Dropdown lists. */
  list: string;
  /** Leave an empty field empty: filters, records being edited, and facts nobody should guess. */
  keepEmpty?: boolean;
};

/**
 * A `<select>` whose choices come from the company's dropdown lists. An empty
 * one starts on the list's default, or on its first value when none is set.
 * Children (a placeholder, "All ...") are put in front of the choices.
 */
export function ListSelect({ list: key, keepEmpty = false, children, ref, onChange, ...select }: ListSelectProps) {
  const element = useRef<HTMLSelectElement | null>(null);
  const emptiedByUser = useRef(false);
  const tries = useRef(0);
  const list = useOptionList(key);
  const start = startOf(list);
  const controlled = 'value' in select;
  const given = controlled ? select.value : select.defaultValue;
  const current = isEmpty(given) ? '' : given;

  // The form takes the start value the same way it takes a choice of the user. A
  // form that sets several fields from one snapshot keeps the last one, so this
  // runs until all hold.
  useEffect(() => {
    const node = element.current;
    if (!node || !list) return;
    if (!controlled) {
      if (!node.dataset.started) {
        node.dataset.started = 'true';
        node.value = isEmpty(current) && !keepEmpty ? start : String(current);
      }
      return;
    }
    if (!isEmpty(current)) {
      tries.current = 0;
      return;
    }
    if (keepEmpty || !start || select.disabled || emptiedByUser.current || tries.current >= 40) return;
    tries.current += 1;
    onChange?.(changeTo(node, start));
  });

  const values = list?.values ?? [];
  const own = ownValues(children);
  const known = new Set([...own, ...values.filter((v) => v.isActive).map((v) => v.value)]);
  const held = isEmpty(current) || known.has(String(current)) ? null : String(current);

  return (
    <select
      {...select}
      {...(controlled && { value: current })}
      ref={(node) => {
        element.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
      }}
      onChange={(event) => {
        if (event.nativeEvent.isTrusted) emptiedByUser.current = event.target.value === '';
        onChange?.(event);
      }}
    >
      {children}
      {controlled && isEmpty(current) && !own.includes('') && <option value="">Select</option>}
      {values.map((v) => v.isActive && <option key={v.value} value={v.value}>{v.label}</option>)}
      {held !== null && <option value={held}>{values.find((v) => v.value === held)?.label ?? held}</option>}
    </select>
  );
}
