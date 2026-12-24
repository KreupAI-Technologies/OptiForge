'use client';

import { useEffect, useState } from 'react';
import apiClient from '@/lib/api-client';

/** An item master record as a pick-list option. */
export interface ItemOption {
  id: string;
  code: string;
  name: string;
  type: string;
  uom: string;
  category: string;
  /** Last purchase price, else standard cost; 0 when neither is set. */
  price: number;
  /** HSN/SAC code for GST ('' when not set). */
  hsn: string; currency?: string;
}

let cache: Promise<ItemOption[]> | null = null;

function loadItems(): Promise<ItemOption[]> {
  if (!cache) {
    cache = apiClient
      .get('/core/items', { params: { limit: 1000 } })
      .then((r: any) => {
        const data = Array.isArray(r?.data?.data) ? r.data.data : Array.isArray(r?.data) ? r.data : [];
        return data
          .filter((i: any) => !i?.status || i.status === 'Active')
          .map((i: any) => ({
            id: String(i.id),
            code: i.itemCode ?? '',
            name: i.itemName ?? '',
            type: i.itemType ?? '',
            uom: i.baseUOM ?? i.uom ?? '',
            category: i.category ?? '',
            price: Number(i.lastPurchasePrice) || Number(i.standardCost) || 0,
            hsn: i.hsnCode ?? '', currency: i.currency,
          }))
          .sort((a: ItemOption, b: ItemOption) => (a.code ?? '').localeCompare(b.code ?? ''));
      })
      .catch((err) => {
        cache = null;
        throw err;
      });
  }
  return cache;
}

/** Active items from the item master, loaded once per page session. */
export function useItemOptions(): ItemOption[] {
  const [rows, setRows] = useState<ItemOption[]>([]);
  useEffect(() => {
    let live = true;
    loadItems()
      .then((r) => live && setRows(r))
      .catch(() => live && setRows([]));
    return () => {
      live = false;
    };
  }, []);
  return rows;
}
