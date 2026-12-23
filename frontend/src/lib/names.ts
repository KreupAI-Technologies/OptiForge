import { useEffect, useState } from 'react';
import { apiClient } from '@/services/api/client';

type Row = Record<string, unknown>;

const text = (value: unknown) => String(value ?? '').trim();

const person = (r: Row) => text(r.fullName) || `${text(r.firstName)} ${text(r.lastName)}`.trim();

/** The lists whose ids show up on other records, and how each one is written for a reader. */
const LISTS = {
  work: [
    { endpoint: '/hr/departments', label: (r: Row) => text(r.name) || text(r.code) },
    { endpoint: '/hr/designations', label: (r: Row) => text(r.title) || text(r.code) },
    { endpoint: '/hr/employees', label: (r: Row) => person(r) || text(r.employeeCode) },
    { endpoint: '/projects', label: (r: Row) => text(r.projectCode) || text(r.name) },
  ],
  production: [{ endpoint: '/production/work-order', label: (r: Row) => text(r.workOrderNumber) }],
  crm: [
    { endpoint: '/crm/customers', label: (r: Row) => text(r.customerName) },
    { endpoint: '/crm/leads', label: (r: Row) => person(r) || text(r.company) },
    { endpoint: '/crm/contacts', label: person },
    { endpoint: '/crm/opportunities', label: (r: Row) => text(r.name) },
  ],
};

export type NameGroup = keyof typeof LISTS;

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
const cached = new Map<NameGroup, { at: number; names: Promise<NameOf> }>();

/**
 * Reads the names of a group once a minute at most. A list that cannot be read,
 * for example because the user may not see it, only leaves its own names out.
 */
export function loadNames(group: NameGroup = 'work'): Promise<NameOf> {
  const kept = cached.get(group);
  if (kept && Date.now() - kept.at <= KEEP_MS) return kept.names;
  const lists = LISTS[group];
  const names = Promise.allSettled(lists.map((list) => readList(list.endpoint))).then((results) => {
    const known = new Map<string, string>();
    results.forEach((result, i) => {
      if (result.status !== 'fulfilled') return;
      for (const row of result.value) known.set(text(row.id), lists[i].label(row));
    });
    return namesFrom(known);
  });
  cached.set(group, { at: Date.now(), names });
  return names;
}

/** The same names for a screen that reads the ids while it draws. */
export function useNames(group: NameGroup = 'work'): NameOf {
  const [nameOf, setNameOf] = useState<NameOf>(() => namesFrom(new Map()));
  useEffect(() => {
    let left = false;
    void loadNames(group).then((names) => {
      if (!left) setNameOf(() => names);
    });
    return () => {
      left = true;
    };
  }, [group]);
  return nameOf;
}
