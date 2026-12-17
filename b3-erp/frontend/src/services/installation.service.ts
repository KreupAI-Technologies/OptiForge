/**
 * After-sales installations over /after-sales/installations:
 *   pending -> scheduled -> in progress -> completed -> handed over
 * with a site survey before scheduling, a lead technician who cannot be
 * double-booked, on-site steps, tests and serials before completion, and
 * warranties registered at handover.
 */
import { apiClient, call } from './crm-api';

export type InstallationStatus = 'pending' | 'scheduled' | 'in_progress' | 'completed' | 'handed_over' | 'cancelled';

export const INSTALL_STATUS_LABEL: Record<InstallationStatus, string> = {
  pending: 'Pending',
  scheduled: 'Scheduled',
  in_progress: 'In progress',
  completed: 'Completed',
  handed_over: 'Handed over',
  cancelled: 'Cancelled',
};
export const INSTALL_STATUS_TONE: Record<InstallationStatus, string> = {
  pending: 'bg-gray-100 text-gray-700',
  scheduled: 'bg-blue-100 text-blue-700',
  in_progress: 'bg-amber-100 text-amber-700',
  completed: 'bg-teal-100 text-teal-700',
  handed_over: 'bg-green-100 text-green-700',
  cancelled: 'bg-red-100 text-red-700',
};
export const SITE_CHECKS = ['electrical', 'water', 'gas', 'drainage', 'ventilation', 'space', 'access'] as const;
export const INSTALL_STEPS = [
  'unpacking',
  'positioning',
  'levelling',
  'utilities_connected',
  'functional_test',
  'safety_test',
  'customer_training',
] as const;
export type InstallStep = (typeof INSTALL_STEPS)[number];

export interface InstallationItem {
  productName: string;
  productCode?: string | null;
  quantity: number;
  serialNumber?: string | null;
  warrantyMonths?: number | null;
  warrantyId?: string | null;
}
export interface SiteSurvey {
  surveyedAt: string;
  surveyedBy: string;
  checks: Record<string, boolean>;
  notes?: string | null;
  ready: boolean;
}
export interface InstallationEvent {
  at: string;
  by: string;
  action: string;
  note?: string | null;
}

export interface Installation {
  id: string;
  installationNumber: string;
  salesOrderNumber: string | null;
  customerId: string | null;
  customerName: string;
  customerContact: string | null;
  customerEmail: string | null;
  customerPhone: string | null;
  installationAddress: string;
  city: string | null;
  state: string | null;
  pincode: string | null;
  siteContactPerson: string | null;
  siteContactPhone: string | null;
  siteSurvey: SiteSurvey | null;
  siteReady: boolean;
  equipmentItems: InstallationItem[];
  totalItems: number;
  requestedDate: string | null;
  scheduledDate: string | null;
  scheduledTimeSlot: string | null;
  estimatedDuration: number | null;
  assignedTeam: string | null;
  leadTechnicianId: string | null;
  leadTechnician: string | null;
  technicianIds: string[] | null;
  rescheduleCount: number;
  actualStartDate: string | null;
  actualEndDate: string | null;
  stepsDone: InstallStep[];
  installationNotes: string | null;
  configurationDone: string | null;
  testingDone: boolean;
  trainingProvided: boolean;
  customerSignature: string | null;
  signoffDate: string | null;
  installationReport: string | null;
  status: InstallationStatus;
  completionPercentage: number;
  hasIssues: boolean;
  issueDescription: string | null;
  customerRating: number | null;
  cancellationReason: string | null;
  remarks: string | null;
  overdue: boolean;
  timeline: InstallationEvent[];
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface InstallationStats {
  total: number;
  byStatus: Record<string, number>;
  pending: number;
  scheduled: number;
  inProgress: number;
  completed: number;
  awaitingHandover: number;
  thisWeek: number;
  overdue: number;
  withIssues: number;
  avgInstallDays: number;
  avgRating: number | null;
}

export interface InstallationInput {
  customerId?: string;
  customerName?: string;
  customerContact?: string | null;
  customerPhone?: string | null;
  customerEmail?: string | null;
  installationAddress: string;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  siteContactPerson?: string | null;
  siteContactPhone?: string | null;
  salesOrderNumber?: string | null;
  requestedDate?: string | null;
  estimatedDuration?: number | null;
  remarks?: string | null;
  equipmentItems: Array<{ productName: string; productCode?: string | null; quantity: number; serialNumber?: string | null; warrantyMonths?: number }>;
}

const base = '/after-sales/installations';

export const installations = {
  list(params: { status?: string; search?: string; customerId?: string; from?: string; to?: string } = {}) {
    return call<Installation[]>(() => apiClient.get(base, { params }), 'Failed to load installations');
  },
  get(id: string) {
    return call<Installation>(() => apiClient.get(`${base}/${id}`), 'Failed to load installation');
  },
  statistics() {
    return call<InstallationStats>(() => apiClient.get(`${base}/statistics`), 'Failed to load statistics');
  },
  create(body: InstallationInput) {
    return call<Installation>(() => apiClient.post(base, body), 'Failed to register installation');
  },
  update(id: string, body: Partial<Omit<InstallationInput, 'customerId' | 'customerName'>>) {
    return call<Installation>(() => apiClient.patch(`${base}/${id}`, body), 'Failed to save installation');
  },
  siteSurvey(id: string, body: { checks: Record<string, boolean>; notes?: string }) {
    return call<Installation>(() => apiClient.post(`${base}/${id}/site-survey`, body), 'Failed to save survey');
  },
  schedule(
    id: string,
    body: {
      scheduledDate: string;
      scheduledTimeSlot: string;
      leadTechnicianId: string;
      technicianIds?: string[];
      assignedTeam?: string;
      overrideReadiness?: boolean;
      note?: string;
    },
  ) {
    return call<Installation>(() => apiClient.post(`${base}/${id}/schedule`, body), 'Failed to schedule');
  },
  start(id: string) {
    return call<Installation>(() => apiClient.post(`${base}/${id}/start`, {}), 'Failed to start');
  },
  progress(id: string, body: { stepsDone: InstallStep[]; installationNotes?: string; hasIssues?: boolean; issueDescription?: string }) {
    return call<Installation>(() => apiClient.post(`${base}/${id}/progress`, body), 'Failed to save progress');
  },
  complete(id: string, body: { installationReport: string; configurationDone?: string; serials?: Array<{ index: number; serialNumber: string }> }) {
    return call<Installation>(() => apiClient.post(`${base}/${id}/complete`, body), 'Failed to complete');
  },
  handover(
    id: string,
    body: { signedOffBy: string; trainingProvided: boolean; customerRating?: number; registerWarranties?: boolean; defaultWarrantyMonths?: number },
  ) {
    return call<Installation>(() => apiClient.post(`${base}/${id}/handover`, body), 'Failed to hand over');
  },
  cancel(id: string, reason: string) {
    return call<Installation>(() => apiClient.post(`${base}/${id}/cancel`, { reason }), 'Failed to cancel');
  },
  remove(id: string) {
    return call<{ id: string; deleted: boolean }>(() => apiClient.delete(`${base}/${id}`), 'Failed to delete');
  },
};

/**
 * Kept for the Sales delivery screen, which reads installations through this
 * name: rows carry the older field names alongside the current ones.
 */
export class InstallationService {
  static async getAllInstallationJobs(params: { status?: string; search?: string } = {}) {
    const rows = await installations.list(params);
    return rows.map((r) => ({
      ...r,
      siteAddress: r.installationAddress,
      scheduledTime: r.scheduledTimeSlot ?? '',
      equipmentCount: r.totalItems,
      teamLeaderName: r.leadTechnician ?? '',
      completionDate: r.actualEndDate ?? undefined,
      rating: r.customerRating ?? undefined,
      documentsHandedOver: r.status === 'handed_over',
    }));
  }
}

export const installationService = installations;
