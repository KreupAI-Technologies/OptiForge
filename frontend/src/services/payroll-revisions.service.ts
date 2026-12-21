/**
 * Salary revisions / increments (/hr/salary-revisions, category 'revision')
 * and employee investment declarations (/hr/tax-declarations).
 */
import apiClient from '@/lib/api-client';

export { apiError } from '@/services/safety-incidents.service';

const list = <T,>(data: unknown): T[] => (Array.isArray(data) ? (data as T[]) : Array.isArray((data as any)?.data) ? (data as any).data : []);

export const REVISION_TYPES = ['annual', 'performance', 'promotion', 'market', 'correction'] as const;
export type RevisionStatus = 'proposed' | 'approved' | 'implemented' | 'cancelled';

export interface SalaryRevision {
  id: string;
  category: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  designation?: string | null;
  department?: string | null;
  effectiveDate: string;
  currentSalary: number | string;
  revisedSalary: number | string;
  incrementPercent: number | string;
  status: RevisionStatus | string;
  details?: {
    revisionType?: string;
    reason?: string;
    currentBasic?: number;
    revisedBasic?: number;
    currentCtc?: number;
    revisedCtc?: number;
    newDesignation?: string | null;
    email?: string | null;
    proposedBy?: string;
    approvedBy?: string;
    implementedBy?: string;
    implementedAt?: string;
    letterNumber?: string;
    letterSentAt?: string;
    cancelReason?: string;
    [k: string]: unknown;
  } | null;
  createdAt?: string;
}

export interface EmployeeSalary {
  id: string;
  employeeCode: string;
  fullName?: string | null;
  firstName?: string;
  lastName?: string;
  grossSalary?: number | string | null;
  basicSalary?: number | string | null;
  ctc?: number | string | null;
  status?: string;
  joiningDate?: string;
  department?: { name?: string } | null;
  designation?: { title?: string; name?: string } | null;
}

export const SalaryRevisionService = {
  async list(status?: string): Promise<SalaryRevision[]> {
    return list<SalaryRevision>((await apiClient.get('/hr/salary-revisions', { params: { category: 'revision', status } })).data);
  },
  async employees(): Promise<EmployeeSalary[]> {
    return list<EmployeeSalary>((await apiClient.get('/hr/employees')).data);
  },
  async propose(body: {
    employeeId: string;
    revisionType: string;
    effectiveDate: string;
    incrementPercent?: number;
    revisedGross?: number;
    newDesignation?: string;
    reason: string;
  }): Promise<SalaryRevision> {
    return (await apiClient.post<SalaryRevision>('/hr/salary-revisions/propose', body)).data;
  },
  async proposeBulk(body: { employeeIds: string[]; incrementPercent: number; effectiveDate: string; reason: string; revisionType?: string }): Promise<{
    created: SalaryRevision[];
    skipped: Array<{ employeeId: string; reason: string }>;
  }> {
    return (await apiClient.post('/hr/salary-revisions/propose-bulk', body)).data;
  },
  async approve(id: string): Promise<SalaryRevision> {
    return (await apiClient.post<SalaryRevision>(`/hr/salary-revisions/${id}/approve`)).data;
  },
  async cancel(id: string, reason: string): Promise<SalaryRevision> {
    return (await apiClient.post<SalaryRevision>(`/hr/salary-revisions/${id}/cancel`, { reason })).data;
  },
  async implement(id: string): Promise<SalaryRevision> {
    return (await apiClient.post<SalaryRevision>(`/hr/salary-revisions/${id}/implement`)).data;
  },
  async letterSent(id: string): Promise<SalaryRevision> {
    return (await apiClient.post<SalaryRevision>(`/hr/salary-revisions/${id}/letter-sent`)).data;
  },
};

// ---- Investment declarations ----------------------------------------------------

export const TAX_SECTIONS: Array<{ key: string; label: string; cap: number | null }> = [
  { key: '80C', label: '80C (PPF, ELSS, LIC, tuition, home loan principal)', cap: 150000 },
  { key: '80D', label: '80D (health insurance)', cap: 75000 },
  { key: '80E', label: '80E (education loan interest)', cap: null },
  { key: '80G', label: '80G (donations)', cap: null },
  { key: '24B', label: '24(b) (home loan interest)', cap: 200000 },
  { key: '80CCD1B', label: '80CCD(1B) (NPS)', cap: 50000 },
  { key: 'HRA', label: 'HRA exemption', cap: null },
  { key: 'OTHER', label: 'Other', cap: null },
];

export function cappedTotal(amounts?: Record<string, number> | null): number {
  if (!amounts) return 0;
  return TAX_SECTIONS.reduce((t, s) => t + Math.min(Math.max(0, Number(amounts[s.key]) || 0), s.cap ?? Infinity), 0);
}

/** Indian financial year (April-March), e.g. "2026-27". */
export function currentFinancialYear(d = new Date()): string {
  const start = d.getMonth() + 1 >= 4 ? d.getFullYear() : d.getFullYear() - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

export interface TaxDeclaration {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  department?: string | null;
  financialYear: string;
  amount: number | string;
  status: 'draft' | 'submitted' | 'verified' | 'approved' | 'rejected' | string;
  details?: {
    regime?: 'old' | 'new';
    declared?: Record<string, number>;
    verified?: Record<string, number> | null;
    proofs?: Array<{ section: string; reference: string; amount: number; at: string; by: string }>;
    rentPaid?: number | null;
    landlordPan?: string | null;
    submittedBy?: string;
    submittedAt?: string;
    verifiedBy?: string;
    verifyNote?: string | null;
    approvedBy?: string;
    rejectReason?: string | null;
    [k: string]: unknown;
  } | null;
  updatedAt?: string;
}

export const TaxDeclarationService = {
  async list(financialYear?: string): Promise<TaxDeclaration[]> {
    return list<TaxDeclaration>((await apiClient.get('/hr/tax-declarations', { params: { financialYear } })).data);
  },
  async save(body: { employeeId: string; financialYear: string; regime: 'old' | 'new'; declared: Record<string, number>; rentPaid?: number; landlordPan?: string }): Promise<TaxDeclaration> {
    return (await apiClient.post<TaxDeclaration>('/hr/tax-declarations', body)).data;
  },
  async addProof(id: string, body: { section: string; reference: string; amount: number }): Promise<TaxDeclaration> {
    return (await apiClient.post<TaxDeclaration>(`/hr/tax-declarations/${id}/proofs`, body)).data;
  },
  async submit(id: string): Promise<TaxDeclaration> {
    return (await apiClient.post<TaxDeclaration>(`/hr/tax-declarations/${id}/submit`)).data;
  },
  async verify(id: string, verified: Record<string, number>, note?: string): Promise<TaxDeclaration> {
    return (await apiClient.post<TaxDeclaration>(`/hr/tax-declarations/${id}/verify`, { verified, note })).data;
  },
  async approve(id: string): Promise<TaxDeclaration> {
    return (await apiClient.post<TaxDeclaration>(`/hr/tax-declarations/${id}/approve`)).data;
  },
  async reject(id: string, reason: string): Promise<TaxDeclaration> {
    return (await apiClient.post<TaxDeclaration>(`/hr/tax-declarations/${id}/reject`, { reason })).data;
  },
};
