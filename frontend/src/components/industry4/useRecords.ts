'use client';

import { useCallback, useEffect, useState } from 'react';

/** Loads a list once and on reload(); errors become a message, never sample data. */
export function useRecords<T>(load: () => Promise<T[]>) {
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await load();
      setRows(Array.isArray(r) ? r : []);
    } catch (e: any) {
      const msg = e?.response?.data?.message;
      setError((Array.isArray(msg) ? msg.join('; ') : msg) || e?.message || 'Failed to load');
      setRows([]);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    reload();
  }, [reload]);
  return { rows, loading, error, reload };
}

export const today = () => new Date().toISOString().slice(0, 10);
