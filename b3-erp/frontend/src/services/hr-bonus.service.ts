/**
 * Bonus schemes and bonus calculations over /hr/bonus. Drafts are computed
 * for every payable employee under a scheme, adjusted, approved (not your
 * own), then paid with the next payroll run, which taxes them that month.
 */
import apiClient from '@/lib/api-client';

const COMPANY = 'current';

export interface BonusType {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  calculationType: 'Fixed' | 'PercentageOfBasic' | 'PercentageOfGross' | 'PercentageOfCTC' | 'Custom';
  defaultPercent?: number | null;
  defaultAmount?: number | null;
  frequency: 'Annual' | 'Quarterly' | 'Monthly' | 'OneTime';
  taxable: boolean;
  isStatutory: boolean;
  isActive: boolean;
}

export interface BonusCalculation {
  id: string;
  bonusTypeId: string;
  bonusType?: BonusType;
  employeeId: string;
  financialYear: string;
  period?: string | null;
  bonusableAmount: number;
  calculatedAmount: number;
  adjustments: number;
  finalAmount: number;
  status: 'Draft' | 'Approved' | 'Paid' | 'Cancelled';
  approvedBy?: string | null;
  paidOn?: string | null;
  payslipId?: string | null;
  remarks?: string | null;
}

const list = <T,>(d: unknown): T[] => (Array.isArray(d) ? d : Array.isArray((d as any)?.data) ? (d as any).data : []);

export const HrBonusService = {
  async types(): Promise<BonusType[]> {
    return list<BonusType>((await apiClient.get('/hr/bonus/types', { params: { companyId: COMPANY } })).data);
  },
  async createType(body: Omit<BonusType, 'id' | 'isActive'>): Promise<BonusType> {
    return (await apiClient.post('/hr/bonus/types', { ...body, companyId: COMPANY })).data;
  },
  async updateType(id: string, body: Partial<BonusType>): Promise<BonusType> {
    return (await apiClient.put(`/hr/bonus/types/${id}`, body)).data;
  },
  async deleteType(id: string): Promise<void> {
    await apiClient.delete(`/hr/bonus/types/${id}`);
  },
  async calculations(filter: { financialYear?: string; bonusTypeId?: string; status?: string } = {}): Promise<BonusCalculation[]> {
    return list<BonusCalculation>((await apiClient.get('/hr/bonus/calculations', { params: { companyId: COMPANY, limit: 1000, ...filter } })).data);
  },
  async generate(bonusTypeId: string, financialYear: string, period?: string): Promise<{ created: number; skippedExisting: number; ineligible: number }> {
    return (await apiClient.post('/hr/bonus/calculations/generate', { bonusTypeId, financialYear, period })).data;
  },
  async adjust(id: string, adjustments: number, remarks?: string): Promise<BonusCalculation> {
    return (await apiClient.put(`/hr/bonus/calculations/${id}`, { adjustments, remarks })).data;
  },
  async approve(id: string): Promise<BonusCalculation> {
    return (await apiClient.post(`/hr/bonus/calculations/${id}/approve`, {})).data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/hr/bonus/calculations/${id}`);
  },
};

/** Current Indian financial year, e.g. 2026-27. */
export function currentFinancialYear(d = new Date()): string {
  const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  return `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
}
