'use client';

import { useEffect, useState } from 'react';
import apiClient from '@/lib/api-client';
import type { CompanyInfo } from '@/components/print/PDFTemplates';

/**
 * The signed-in company's letterhead (name, address, contacts, tax id) from
 * GET /auth/active-company/letterhead, for printed documents. Null until it
 * loads, or when no company is chosen.
 */
export function useCompanyLetterhead(): CompanyInfo | null {
  const [letterhead, setLetterhead] = useState<CompanyInfo | null>(null);
  useEffect(() => {
    let alive = true;
    apiClient
      .get<CompanyInfo | null>('/auth/active-company/letterhead')
      .then((res) => {
        if (alive) setLetterhead(res.data?.name ? res.data : null);
      })
      .catch(() => {
        if (alive) setLetterhead(null);
      });
    return () => {
      alive = false;
    };
  }, []);
  return letterhead;
}
