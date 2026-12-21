/**
 * Employee loans (/hr/loans) and salary advances (/hr/advances). A request
 * is approved (by someone other than the borrower) or rejected, then
 * disbursed, which creates the EMI / instalment schedule; payroll withholds
 * what falls due each month and marks it deducted when salaries are paid.
 */
import apiClient from '@/lib/api-client';

/** Replaced by the signed-in user's company on the server. */
const COMPANY = 'current';

export interface LoanType {
  id: string;
  code: string;
  name: string;
  interestType: string;
  defaultInterestRate: number;
  maxAmount?: number | null;
  maxTenureMonths?: number | null;
}

export interface LoanRepayment {
  id: string;
  emiNumber: number;
  dueDate: string;
  principalAmount: number;
  interestAmount: number;
  emiAmount: number;
  balanceAfterEMI: number;
  status: string;
  deductionDate?: string | null;
  payslipId?: string | null;
  loan?: EmployeeLoan;
}

export interface EmployeeLoan {
  id: string;
  loanNumber: string;
  loanTypeId: string;
  loanType?: LoanType;
  employeeId: string;
  requestDate: string;
  requestedAmount: number;
  approvedAmount?: number | null;
  interestRate: number;
  tenureMonths: number;
  emiAmount?: number | null;
  totalRepayable?: number | null;
  outstandingBalance?: number | null;
  paidEMIs: number;
  remainingEMIs?: number | null;
  status: string;
  approvedBy?: string | null;
  rejectionReason?: string | null;
  disbursementDate?: string | null;
  remarks?: string | null;
  repayments?: LoanRepayment[];
}

export interface AdvanceRecovery {
  id: string;
  installmentNumber: number;
  dueDate: string;
  amount: number;
  status: string;
}

export interface SalaryAdvance {
  id: string;
  advanceNumber: string;
  employeeId: string;
  requestDate: string;
  requestedAmount: number;
  approvedAmount?: number | null;
  purpose?: string | null;
  repaymentMonths: number;
  monthlyDeduction?: number | null;
  status: string;
  approvedBy?: string | null;
  rejectionReason?: string | null;
  paidAmount: number;
  balanceAmount?: number | null;
  recoveries?: AdvanceRecovery[];
}

export interface EmployeeOption {
  id: string;
  employeeCode: string;
  fullName?: string | null;
  firstName?: string;
  lastName?: string;
}

const list = <T,>(data: unknown): T[] => (Array.isArray(data) ? data : Array.isArray((data as any)?.data) ? (data as any).data : []);

export const HrLoansService = {
  async employees(): Promise<EmployeeOption[]> {
    return list<EmployeeOption>((await apiClient.get('/hr/employees')).data);
  },
  async loanTypes(): Promise<LoanType[]> {
    return list<LoanType>((await apiClient.get('/hr/loans/types', { params: { companyId: COMPANY } })).data);
  },
  async createLoanType(body: { code: string; name: string; interestType: string; defaultInterestRate?: number; maxAmount?: number; maxTenureMonths?: number }): Promise<LoanType> {
    return (await apiClient.post('/hr/loans/types', { ...body, companyId: COMPANY })).data;
  },
  async loans(status?: string): Promise<EmployeeLoan[]> {
    return list<EmployeeLoan>((await apiClient.get('/hr/loans', { params: { companyId: COMPANY, status, limit: 500 } })).data);
  },
  async loan(id: string): Promise<EmployeeLoan> {
    return (await apiClient.get(`/hr/loans/${id}`)).data;
  },
  async requestLoan(body: { loanTypeId: string; employeeId: string; requestedAmount: number; tenureMonths: number; interestRate?: number; remarks?: string }): Promise<EmployeeLoan> {
    return (await apiClient.post('/hr/loans', { ...body, companyId: COMPANY })).data;
  },
  async approveLoan(id: string, approvedAmount?: number): Promise<EmployeeLoan> {
    return (await apiClient.post(`/hr/loans/${id}/approve`, { approvedAmount })).data;
  },
  async rejectLoan(id: string, rejectionReason: string): Promise<EmployeeLoan> {
    return (await apiClient.post(`/hr/loans/${id}/reject`, { rejectionReason })).data;
  },
  async disburseLoan(id: string): Promise<EmployeeLoan> {
    return (await apiClient.post(`/hr/loans/${id}/disburse`)).data;
  },
  async deleteLoan(id: string): Promise<void> {
    await apiClient.delete(`/hr/loans/${id}`);
  },
  async pendingEmis(month: number, year: number): Promise<LoanRepayment[]> {
    return list<LoanRepayment>((await apiClient.get('/hr/loans/pending-emis', { params: { companyId: COMPANY, month, year } })).data);
  },
  async advances(status?: string): Promise<SalaryAdvance[]> {
    return list<SalaryAdvance>((await apiClient.get('/hr/advances', { params: { companyId: COMPANY, status, limit: 500 } })).data);
  },
  async requestAdvance(body: { employeeId: string; requestedAmount: number; repaymentMonths: number; purpose?: string }): Promise<SalaryAdvance> {
    return (await apiClient.post('/hr/advances', { ...body, companyId: COMPANY })).data;
  },
  async approveAdvance(id: string, approvedAmount?: number): Promise<SalaryAdvance> {
    return (await apiClient.post(`/hr/advances/${id}/approve`, { approvedAmount })).data;
  },
  async rejectAdvance(id: string, rejectionReason: string): Promise<SalaryAdvance> {
    return (await apiClient.post(`/hr/advances/${id}/reject`, { rejectionReason })).data;
  },
  async disburseAdvance(id: string): Promise<SalaryAdvance> {
    return (await apiClient.post(`/hr/advances/${id}/disburse`)).data;
  },
  async deleteAdvance(id: string): Promise<void> {
    await apiClient.delete(`/hr/advances/${id}`);
  },
};
