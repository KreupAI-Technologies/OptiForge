'use client';

import { useEffect, useState } from 'react';
import { apiClient } from '@/services/api/client';
import { asArray } from '@/services/crm.service';

type Row = Record<string, unknown>;

const LISTS = {
  opportunity: { endpoint: '/crm/opportunities', label: (r: Row) => String(r.name ?? 'Unnamed opportunity') },
  order: {
    endpoint: '/sales/orders',
    label: (r: Row) => [r.orderNumber, r.customerName].filter(Boolean).join(' - ') || 'Unnumbered order',
  },
};

/** The company's opportunities or sales orders as `<option>`s for a select. */
export function RecordOptions({ kind }: { kind: keyof typeof LISTS }) {
  const [options, setOptions] = useState<{ id: string; label: string }[]>([]);
  useEffect(() => {
    let left = false;
    const { endpoint, label } = LISTS[kind];
    apiClient
      .get(endpoint)
      .then(({ data }) => {
        if (!left) setOptions(asArray<Row>(data).map((r) => ({ id: String(r.id), label: label(r) })));
      })
      .catch(() => {
        // the field is optional: it stays empty when the list cannot be read
      });
    return () => {
      left = true;
    };
  }, [kind]);
  return (
    <>
      {options.map((o) => (
        <option key={o.id} value={o.id}>
          {o.label}
        </option>
      ))}
    </>
  );
}
