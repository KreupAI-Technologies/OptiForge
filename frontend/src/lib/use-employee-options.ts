'use client';

import { useEffect, useState } from 'react';
import apiClient from '@/lib/api-client';

/** An employee as a pick-list option (the company's HR employees). */
export interface EmployeeOption {
  id: string;
  name: string;
  code: string;
  department: string;
  designation: string;
  email: string;
}

export function toEmployeeOption(e: any): EmployeeOption {
  return {
    id: String(e?.id ?? ''),
    name: e?.fullName || [e?.firstName, e?.lastName].filter(Boolean).join(' ') || e?.employeeCode || '',
    code: e?.employeeCode ?? '',
    department: typeof e?.department === 'object' ? e?.department?.name ?? '' : e?.department ?? '',
    designation: typeof e?.designation === 'object' ? e?.designation?.title ?? '' : e?.designation ?? '',
    email: e?.companyEmail ?? e?.personalEmail ?? '',
  };
}

let cache: Promise<EmployeeOption[]> | null = null;

function loadEmployees(): Promise<EmployeeOption[]> {
  if (!cache) {
    cache = apiClient
      .get('/hr/employees')
      .then((r: any) => {
        const data = Array.isArray(r?.data) ? r.data : Array.isArray(r?.data?.data) ? r.data.data : [];
        return data
          .filter((e: any) => !e?.status || !['Terminated', 'Resigned', 'Inactive', 'Relieved'].includes(e.status))
          .map(toEmployeeOption)
          .sort((a: EmployeeOption, b: EmployeeOption) => (a.name ?? '').localeCompare(b.name ?? ''));
      })
      .catch((err) => {
        cache = null;
        throw err;
      });
  }
  return cache;
}

/**
 * Active employees for assignee / inspector / approver pick-lists, loaded once
 * per page session. Empty while loading or when the list can't be read.
 */
export function useEmployeeOptions(): EmployeeOption[] {
  const [rows, setRows] = useState<EmployeeOption[]>([]);
  useEffect(() => {
    let live = true;
    loadEmployees()
      .then((r) => live && setRows(r))
      .catch(() => live && setRows([]));
    return () => {
      live = false;
    };
  }, []);
  return rows;
}

/** The names list with a saved value kept selectable even if it is not (or no longer) an employee. */
export function withValue(names: string[], value?: string | null): string[] {
  return value && !names.includes(value) ? [value, ...names] : names;
}
