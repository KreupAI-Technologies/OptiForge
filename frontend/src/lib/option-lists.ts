import { useEffect, useMemo, useSyncExternalStore } from 'react';
import apiClient from '@/lib/api-client';

/**
 * The dropdown lists of the company (Common masters > Dropdown lists): their
 * values, order and default live in the database, never in a screen.
 */
export interface OptionListValue {
  value: string;
  label: string;
  /** false = no longer offered, kept so that old records still show its label. */
  isActive: boolean;
}

export interface OptionList {
  key: string;
  name: string;
  module: string;
  /** The program works with these codes: they can be renamed and hidden, not added or removed. */
  locked: boolean;
  /** The master that holds the values, if any. */
  source: string | null;
  defaultValue: string | null;
  values: OptionListValue[];
}

const PATH = '/common-masters/option-lists';
const KEEP_MS = 60_000;

let lists: ReadonlyMap<string, OptionList> = new Map();
let readAt = 0;
let reading: Promise<void> | null = null;
const listeners = new Set<() => void>();

export function setOptionLists(rows: readonly OptionList[]): void {
  lists = new Map(rows.map((list) => [list.key, list]));
  readAt = Date.now();
  listeners.forEach((tell) => tell());
}

/** Reads the lists again when the last read is over a minute old, or when `force` is set. */
export function loadOptionLists(force = false): Promise<void> {
  if (!force && readAt && Date.now() - readAt < KEEP_MS) return Promise.resolve();
  reading ??= apiClient
    .get<OptionList[]>(PATH)
    .then(({ data }) => setOptionLists(Array.isArray(data) ? data : []))
    .finally(() => {
      reading = null;
    });
  return reading;
}

export async function saveOptionList(
  key: string,
  change: { values?: OptionListValue[]; defaultValue?: string | null },
): Promise<void> {
  const { data } = await apiClient.put<OptionList>(`${PATH}/${key}`, change);
  setOptionLists([...lists.values()].map((list) => (list.key === key ? data : list)));
}

/** The value a new form starts on: the default set for the list, else its first value. */
export function startOf(list: OptionList | undefined): string {
  if (!list) return '';
  const offered = list.values.filter((v) => v.isActive);
  return (offered.find((v) => v.value === list.defaultValue) ?? offered[0])?.value ?? '';
}

/**
 * The start value of a list for a form's first state. Empty until the lists
 * have been read; `<ListSelect>` then fills it in.
 */
export const listStart = <T extends string = string>(key: string): T => startOf(lists.get(key)) as T;

/** The same for a list of numbers, such as tax rates; NaN until the lists have been read. */
export const listStartNumber = (key: string): number => parseFloat(startOf(lists.get(key)));

const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => {
    listeners.delete(tell);
  };
};
const none: ReadonlyMap<string, OptionList> = new Map();

export function useOptionLists(): ReadonlyMap<string, OptionList> {
  useEffect(() => {
    loadOptionLists().catch(() => {
      // Not signed in, or offline: a select still shows the value it holds.
    });
  }, []);
  return useSyncExternalStore(subscribe, () => lists, () => none);
}

export const useOptionList = (key: string): OptionList | undefined => useOptionLists().get(key);

/** The values a list offers, for a filter that mixes them with values of the loaded records. */
export function useListValues(key: string): string[] {
  const list = useOptionList(key);
  return useMemo(() => (list?.values ?? []).filter((v) => v.isActive).map((v) => v.value), [list]);
}
