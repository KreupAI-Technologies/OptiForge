import { useEffect, useState } from 'react';
import { apiClient } from '@/services/api/client';

type Row = Record<string, unknown>;

const text = (value: unknown) => String(value ?? '').trim();

/** The lists whose ids show up on other records, and how each one is written for a reader. */
const LISTS: { endpoint: string; label: (row: Row) => string }[] = [
  { endpoint: '/hr/departments', label: (r) => text(r.name) || text(r.code) },
  { endpoint: '/hr/designations', label: (r) => text(r.title) || text(r.code) },
  { endpoint: '/hr/employees', label: (r) => text(r.fullName) || `${text(r.firstName)} ${text(r.lastName)}`.trim() || text(r.employeeCode) },
  { endpoint: '/projects', label: (r) => text(r.projectCode) || text(r.name) },
];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The name of the record an id stands for. Text that is not an id comes back as it is; an id nobody knows gives ''. */
export type NameOf = (value: unknown) => string;

export const namesFrom =
  (known: Map<string, string>): NameOf =>
  (value) => {
    const v = text(value);
    return UUID.test(v) ? (known.get(v) ?? '') : v;
  };

const readList = async (endpoint: string): Promise<Row[]> => {
  const { data } = await apiClient.get<Row[] | { data?: Row[]; items?: Row[] }>(endpoint);
  return Array.isArray(data) ? data : (data?.items ?? data?.data ?? []);
};

const KEEP_MS = 60_000;
let cached: { at: number; names: Promise<NameOf> } | null = null;

/**
 * Reads the names once a minute at most. A list that cannot be read, for
 * example because the user may not see it, only leaves its own names out.
 */
export function loadNames(): Promise<NameOf> {
  if (!cached || Date.now() - cached.at > KEEP_MS) {
    const names = Promise.allSettled(LISTS.map((list) => readList(list.endpoint))).then((results) => {
      const known = new Map<string, string>();
      results.forEach((result, i) => {
        if (result.status !== 'fulfilled') return;
        for (const row of result.value) known.set(text(row.id), LISTS[i].label(row));
      });
      return namesFrom(known);
    });
    cached = { at: Date.now(), names };
  }
  return cached.names;
}

/** The same names for a screen that reads the ids while it draws. */
export function useNames(): NameOf {
  const [nameOf, setNameOf] = useState<NameOf>(() => namesFrom(new Map()));
  useEffect(() => {
    let left = false;
    void loadNames().then((names) => {
      if (!left) setNameOf(() => names);
    });
    return () => {
      left = true;
    };
  }, []);
  return nameOf;
}
