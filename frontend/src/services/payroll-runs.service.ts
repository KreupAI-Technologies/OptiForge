/**
 * Payroll runs over /hr/payrolls: Draft -> Processed (slips computed with
 * PF / ESI / PT / TDS) -> Verified -> Approved (by another user) -> Posted
 * (salary journal in finance) -> Paid (bank journal, slips paid).
 */
import apiClient from '@/lib/api-client';

export type PayrollRunStatus =
  | 'Draft'
  | 'Processing'
  | 'Processed'
  | 'Verified'
  | 'Approved'
  | 'Posted'
  | 'Paid'
  | 'Cancelled';

export const RUN_STATUS_LABEL: Record<PayrollRunStatus, string> = {
  Draft: 'Draft',
  Processing: 'Processing',
  Processed: 'Awaiting verification',
  Verified: 'Awaiting approval',
  Approved: 'Approved, not posted',
  Posted: 'Posted, awaiting payment',
  Paid: 'Paid',
  Cancelled: 'Cancelled',
};

export interface PayrollRun {
  id: string;
  payrollNumber: string;
  title: string;
  period: string;
  month: number;
  year: number;
  startDate: string;
  endDate: string;
  paymentDate: string;
  status: PayrollRunStatus;
  totalEmployees: number;
  processedEmployees: number;
  totalGrossSalary: number | string;
  totalDeductions: number | string;
  totalNetSalary: number | string;
  totalEmployerContributions: number | string;
  totalCTC: number | string;
  journalEntryId?: string | null;
  paymentReferenceNumber?: string | null;
  bankTransactionId?: string | null;
  processedBy?: string | null;
  processedAt?: string | null;
  verifiedBy?: string | null;
  verifiedAt?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  postedBy?: string | null;
  postedAt?: string | null;
  paidBy?: string | null;
  paidAt?: string | null;
  remarks?: string | null;
  createdBy?: string | null;
  summary?: Record<string, any> | null;
  /** recoveryErrors: loan EMIs, advance instalments or bonuses the payment could not settle. */
  metadata?: { recoveryErrors?: string[] } & Record<string, any> | null;
}

export interface SalarySlipLine {
  component: string;
  amount: number;
}

/** Lines are kept as a list, or on older slips as { component: amount }. */
const toLines = (v: SalarySlipLine[] | Record<string, number> | null | undefined): SalarySlipLine[] =>
  Array.isArray(v) ? v : Object.entries(v ?? {}).map(([component, amount]) => ({ component, amount }));

const withLines = (slip: SalarySlip): SalarySlip => ({
  ...slip,
  earnings: toLines(slip.earnings),
  deductions: toLines(slip.deductions),
});

export interface SalarySlip {
  id: string;
  slipNumber: string;
  payrollId: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  designation?: string;
  department?: string;
  bankAccount?: string | null;
  panNumber?: string | null;
  pfNumber?: string | null;
  esiNumber?: string | null;
  month: number;
  year: number;
  paymentDate?: string;
  workingDays: number;
  paidDays: number;
  lopDays: number;
  earnings: SalarySlipLine[];
  deductions: SalarySlipLine[];
  grossSalary: number | string;
  totalDeductions: number | string;
  netSalary: number | string;
  pfEmployeeContribution: number | string;
  pfEmployerContribution: number | string;
  esiEmployeeContribution: number | string;
  esiEmployerContribution: number | string;
  professionalTax: number | string;
  tds: number | string;
  status: string;
  paymentMode?: string;
  paymentReferenceNumber?: string | null;
}

export interface NewPayrollRun {
  title: string;
  period?: string;
  month: number;
  year: number;
  startDate: string;
  endDate: string;
  paymentDate: string;
  remarks?: string;
}

export const PayrollRunsService = {
  async list(status?: string): Promise<PayrollRun[]> {
    const { data } = await apiClient.get<PayrollRun[]>('/hr/payrolls', { params: status ? { status } : {} });
    return Array.isArray(data) ? data : [];
  },
  async get(id: string): Promise<PayrollRun> {
    return (await apiClient.get<PayrollRun>(`/hr/payrolls/${id}`)).data;
  },
  async create(body: NewPayrollRun): Promise<PayrollRun> {
    return (await apiClient.post<PayrollRun>('/hr/payrolls', { period: 'Monthly', ...body })).data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/hr/payrolls/${id}`);
  },
  async slips(id: string): Promise<SalarySlip[]> {
    return (await apiClient.get<SalarySlip[]>(`/hr/payrolls/${id}/slips`)).data.map(withLines);
  },
  async process(id: string): Promise<PayrollRun> {
    return (await apiClient.post<PayrollRun>(`/hr/payrolls/${id}/process`)).data;
  },
  async verify(id: string, remarks?: string): Promise<PayrollRun> {
    return (await apiClient.post<PayrollRun>(`/hr/payrolls/${id}/verify`, { remarks })).data;
  },
  async sendBack(id: string, reason: string): Promise<PayrollRun> {
    return (await apiClient.post<PayrollRun>(`/hr/payrolls/${id}/send-back`, { reason })).data;
  },
  async approve(id: string): Promise<PayrollRun> {
    return (await apiClient.post<PayrollRun>(`/hr/payrolls/${id}/approve`)).data;
  },
  async cancel(id: string, reason: string): Promise<PayrollRun> {
    return (await apiClient.post<PayrollRun>(`/hr/payrolls/${id}/cancel`, { reason })).data;
  },
  async postToLedger(id: string): Promise<PayrollRun> {
    return (await apiClient.post<PayrollRun>(`/hr/payrolls/${id}/post-to-gl`)).data;
  },
  async markPaid(id: string, paymentRef: string, bankTransactionId?: string): Promise<PayrollRun> {
    return (
      await apiClient.post<PayrollRun>(`/hr/payrolls/${id}/mark-as-paid`, { paymentRef, bankTransactionId })
    ).data;
  },
  /** Settles again the loan EMIs, advance instalments and bonuses of a paid run (idempotent). */
  async settleRecoveries(id: string): Promise<PayrollRun> {
    return (await apiClient.post<PayrollRun>(`/hr/payrolls/${id}/settle-recoveries`)).data;
  },
  async slip(id: string): Promise<SalarySlip> {
    return withLines((await apiClient.get<SalarySlip>(`/hr/salary-slips/${id}`)).data);
  },
  async allSlips(params: { month?: number; year?: number; payrollId?: string } = {}): Promise<SalarySlip[]> {
    const { data } = await apiClient.get<SalarySlip[]>('/hr/salary-slips', { params });
    return (Array.isArray(data) ? data : []).map(withLines);
  },
};

export function apiError(e: unknown, fallback: string): string {
  const msg = (e as any)?.response?.data?.message;
  if (Array.isArray(msg)) return msg.join('; ');
  if (typeof msg === 'string') return msg;
  return e instanceof Error ? e.message : fallback;
}
