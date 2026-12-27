'use client';

import { useEffect, useState } from 'react';
import { ItAdminService } from '@/services/it-admin.service';

type FilterScreen = 'leads' | 'opportunities' | 'customers' | 'contacts';

const settingKey = (screen: FilterScreen) => `preferences.crm_${screen}_filters`;

/** A list screen's saved filters, stored on the server for the signed-in user. */
export function useSavedFilters<T extends { id: string }>(screen: FilterScreen) {
  const [filters, setFilters] = useState<T[]>([]);

  useEffect(() => {
    let live = true;
    ItAdminService.getMySetting(settingKey(screen))
      .then((setting) => {
        if (live && Array.isArray(setting?.value)) setFilters(setting.value as T[]);
      })
      .catch(() => {
        /* the screen works without them; saving one reports any fault */
      });
    return () => {
      live = false;
    };
  }, [screen]);

  /** Stores the list with this filter added; rejects when the server refuses. */
  const add = async (filter: T) => {
    const next = [...filters, filter];
    await ItAdminService.setMySetting(settingKey(screen), next);
    setFilters(next);
  };

  return { filters, add };
}
