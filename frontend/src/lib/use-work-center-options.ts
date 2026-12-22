'use client';

import { useEffect, useState } from 'react';
import apiClient from '@/lib/api-client';

export interface WorkCenterOption {
  id: string;
  code: string;
  name: string;
}

let cache: Promise<WorkCenterOption[]> | null = null;

/** The company's production work centers (GET /production/work-center). */
export function useWorkCenterOptions(): WorkCenterOption[] {
  const [rows, setRows] = useState<WorkCenterOption[]>([]);
  useEffect(() => {
    let live = true;
    if (!cache) {
      cache = apiClient
        .get('/production/work-center')
        .then((r: any) => {
          const data = Array.isArray(r?.data) ? r.data : Array.isArray(r?.data?.data) ? r.data.data : [];
          return data
            .map((w: any) => ({ id: String(w.id), code: w.workCenterCode ?? '', name: w.workCenterName || w.workCenterCode || '' }))
            .filter((w: WorkCenterOption) => w.name)
            .sort((a: WorkCenterOption, b: WorkCenterOption) => (a.name ?? '').localeCompare(b.name ?? ''));
        })
        .catch((err) => {
          cache = null;
          throw err;
        });
    }
    cache.then((n) => live && setRows(n)).catch(() => live && setRows([]));
    return () => {
      live = false;
    };
  }, []);
  return rows;
}
