/**
 * Monthly statutory returns (PF, ESI, PT) and TDS challans, prepared from the
 * month's approved payroll and then filed with the challan details. Kept in
 * /hr/statutory-filings.
 */
import apiClient from '@/lib/api-client';

export type ReturnKind = 'pf' | 'esi' | 'pt' | 'tds';

export const RETURN_CATEGORY: Record<ReturnKind, string> = {
  pf: 'pf-returns',
  esi: 'esi-returns',
  pt: 'pt',
  tds: 'tds-challan',
};

export interface ReturnLine {
  employeeCode: string;
  employeeName: string;
  uan?: string;
  esiNumber?: string;
  pan?: string;
  wage: number;
  employeeShare: number;
  employerShare: number;
}

export interface StatutoryReturn {
  id: string;
  category: string;
  period: string;
  amount: number | string;
  status: 'generated' | 'filed' | string;
  employeeId?: string | null;
  details: {
    kind?: ReturnKind;
    month?: number;
    year?: number;
    payrolls?: string[];
    employees?: number;
    wages?: number;
    employeeShare?: number;
    employerShare?: number;
    dueDate?: string;
    generatedBy?: string;
    challanNumber?: string;
    acknowledgementNumber?: string | null;
    paidOn?: string;
    late?: boolean;
    filedBy?: string;
    lines?: ReturnLine[];
  } | null;
  createdAt?: string;
}

export const HrStatutoryService = {
  async list(kind: ReturnKind): Promise<StatutoryReturn[]> {
    const { data } = await apiClient.get<StatutoryReturn[]>('/hr/statutory-filings', {
      params: { category: RETURN_CATEGORY[kind] },
    });
    // Only month-level returns (employee-level rows are not returns).
    return (Array.isArray(data) ? data : []).filter((r) => !r.employeeId && r.details?.kind === kind);
  },
  async generate(kind: ReturnKind, month: number, year: number): Promise<StatutoryReturn> {
    return (await apiClient.post<StatutoryReturn>('/hr/statutory-filings/returns/generate', { kind, month, year })).data;
  },
  async file(id: string, body: { challanNumber: string; paidOn: string; acknowledgementNumber?: string }): Promise<StatutoryReturn> {
    return (await apiClient.post<StatutoryReturn>(`/hr/statutory-filings/${id}/file`, body)).data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/hr/statutory-filings/${id}`);
  },
};
