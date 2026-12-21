import { apiClient } from './api/client';

export type EncashmentStatus = 'draft' | 'pending' | 'approved' | 'processed' | 'rejected' | 'cancelled';

/** hr_leave_encashments row as the API returns it (numeric columns arrive as strings). */
export interface LeaveEncashment {
  id: string;
  employeeId: string;
  employeeName: string;
  financialYear: string;
  requestDate: string;
  leaveType: string;
  leaveTypeCode: string;
  leaveTypeId: string | null;
  encashedDays: number | string;
  perDayRate: number | string;
  grossAmount: number | string;
  netAmount: number | string;
  submittedOn?: string | null;
  approvedBy?: string | null;
  approvedOn?: string | null;
  processedOn?: string | null;
  paymentMode?: string | null;
  paymentReference?: string | null;
  paymentMonth?: string | null;
  remarks?: string | null;
  rejectionReason?: string | null;
  status: EncashmentStatus | string;
  approvalLevel?: number;
  approvalTrail?: { level: number; role: string | null; by: string; at: string }[] | null;
  createdBy?: string | null;
  createdAt: string;
}

export interface EncashableLeave {
  leaveTypeId: string;
  code: string;
  name: string;
  year: number;
  available: number;
  pending: number;
  maxEncashmentDays: number | null;
  encashable: number;
  perDayRate: number;
}

export interface EncashmentRule {
  id: string;
  name: string;
  description: string | null;
  minAmount: number | string;
  maxAmount: number | string | null;
  levels: { level: number; role: string }[];
  isActive: boolean;
}

const B = '/hr/leave-encashments';
const data = <T>(r: { data: T }) => r.data;

export const LeaveEncashmentService = {
  list: async (status?: string): Promise<LeaveEncashment[]> =>
    data(await apiClient.get<LeaveEncashment[]>(status ? `${B}?status=${encodeURIComponent(status)}` : B)) ?? [],
  encashable: async (employeeId: string): Promise<EncashableLeave[]> =>
    data(await apiClient.get<EncashableLeave[]>(`${B}/encashable?employeeId=${encodeURIComponent(employeeId)}`)) ?? [],
  create: async (body: { employeeId: string; leaveTypeId: string; encashedDays: number; remarks?: string; status?: 'draft' | 'pending' }) =>
    data(await apiClient.post<LeaveEncashment>(B, body)),
  submit: async (id: string) => data(await apiClient.post<LeaveEncashment>(`${B}/${id}/submit`, {})),
  approve: async (id: string) => data(await apiClient.post<LeaveEncashment>(`${B}/${id}/approve`, {})),
  reject: async (id: string, reason: string) => data(await apiClient.post<LeaveEncashment>(`${B}/${id}/reject`, { reason })),
  cancel: async (id: string) => data(await apiClient.post<LeaveEncashment>(`${B}/${id}/cancel`, {})),
  process: async (id: string, body: { paymentMode: string; paymentReference?: string; paymentMonth?: string }) =>
    data(await apiClient.post<LeaveEncashment>(`${B}/${id}/process`, body)),
  remove: async (id: string) => {
    await apiClient.delete(`${B}/${id}`);
  },
  rules: async (): Promise<EncashmentRule[]> => data(await apiClient.get<EncashmentRule[]>(`${B}/rules`)) ?? [],
  createRule: async (body: Partial<EncashmentRule>) => data(await apiClient.post<EncashmentRule>(`${B}/rules`, body)),
  updateRule: async (id: string, body: Partial<EncashmentRule>) => data(await apiClient.put<EncashmentRule>(`${B}/rules/${id}`, body)),
  removeRule: async (id: string) => {
    await apiClient.delete(`${B}/rules/${id}`);
  },
};
