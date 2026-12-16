/**
 * New-joiner onboarding over /hr/onboarding: one process per employee with a
 * staged checklist (pre-joining -> joining -> orientation), the joining
 * documents and the joining day. Hiring a candidate starts it.
 */
import apiClient from '@/lib/api-client';

export type OnboardingStage = 'pre_joining' | 'joining' | 'orientation';
export type OnboardingStatus = 'pending' | 'in_progress' | 'on_hold' | 'completed' | 'cancelled';
export type ItemStatus = 'pending' | 'in_progress' | 'completed' | 'skipped';

export const STAGE_LABEL: Record<OnboardingStage, string> = {
  pre_joining: 'Pre-joining',
  joining: 'Joining',
  orientation: 'Orientation',
};
export const STATUS_LABEL: Record<OnboardingStatus, string> = {
  pending: 'Pending',
  in_progress: 'In progress',
  on_hold: 'On hold',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

/** Standard steps, by the start of their names (as the backend creates them). */
export const STEP = {
  offer: 'Offer accepted',
  documents: 'Joining documents',
  bgv: 'Background verification',
  medical: 'Pre-employment medical',
  firstDay: 'First day setup',
  idCard: 'ID card issued',
  access: 'System access',
  welcomeKit: 'Welcome kit',
  hrInduction: 'HR induction',
  deptInduction: 'Department induction',
  training: 'Initial training',
  policies: 'Company policies',
} as const;
export type StepKey = keyof typeof STEP;

export const OUTCOMES: Partial<Record<StepKey, Array<{ value: string; label: string }>>> = {
  bgv: [
    { value: 'clear', label: 'Clear' },
    { value: 'discrepancy', label: 'Discrepancy (hold)' },
    { value: 'unable_to_verify', label: 'Unable to verify (hold)' },
  ],
  medical: [
    { value: 'fit', label: 'Fit' },
    { value: 'fit_with_conditions', label: 'Fit with conditions' },
    { value: 'unfit', label: 'Unfit (hold)' },
  ],
};

export interface ChecklistItem {
  id: string;
  category: OnboardingStage;
  itemName: string;
  description?: string;
  isMandatory: boolean;
  dueDate?: string;
  status: ItemStatus;
  completedAt?: string;
  completedBy?: string;
  evidence?: string;
  remarks?: string;
}

export interface JoiningDocument {
  id: string;
  documentType: string;
  documentName: string;
  isMandatory: boolean;
  status: 'pending' | 'submitted' | 'verified' | 'rejected';
  submittedAt?: string;
  verifiedAt?: string;
  verifiedBy?: string;
  documentUrl?: string;
  rejectionReason?: string;
}

export interface Onboarding {
  id: string;
  onboardingNumber: string;
  employeeId: string;
  candidateName: string;
  candidateEmail: string;
  candidatePhone?: string;
  expectedJoiningDate: string;
  actualJoiningDate?: string;
  status: OnboardingStatus;
  currentStage: OnboardingStage;
  completionPercentage: number;
  notes?: string;
  checklistItems: ChecklistItem[];
  documents: JoiningDocument[];
  createdAt: string;
  updatedAt: string;
}

export interface OnboardingSummary {
  inProgress: number;
  preJoining: number;
  joining: number;
  orientation: number;
  onHold: number;
  joiningNext14Days: number;
  completedThisMonth: number;
  averageCompletion: number;
}

function apiError(err: any, fallback: string): Error {
  const data = err?.response?.data;
  const msg = Array.isArray(data?.message) ? data.message.join('; ') : data?.message;
  return new Error(msg || err?.message || fallback);
}

async function call<T>(fn: () => Promise<{ data: T }>, fallback: string): Promise<T> {
  try {
    return (await fn()).data;
  } catch (err) {
    throw apiError(err, fallback);
  }
}

const B = '/hr/onboarding';

export const onboardingService = {
  summary: () => call<OnboardingSummary>(() => apiClient.get(`${B}/summary`), 'Failed to load the summary'),
  list: (f: { status?: OnboardingStatus[]; stage?: OnboardingStage[]; search?: string } = {}) =>
    call<Onboarding[]>(
      () => apiClient.get(B, { params: { status: f.status?.join(',') || undefined, stage: f.stage?.join(',') || undefined, search: f.search || undefined } }),
      'Failed to load onboarding',
    ),
  get: (id: string) => call<Onboarding>(() => apiClient.get(`${B}/${id}`), 'Onboarding not found'),
  start: (body: { employeeId: string; expectedJoiningDate?: string; notes?: string }) =>
    call<Onboarding>(() => apiClient.post(B, body), 'Failed to start onboarding'),
  updateItem: (id: string, itemId: string, body: { status: 'completed' | 'pending' | 'skipped'; remarks?: string; evidence?: string; outcome?: string }) =>
    call<Onboarding>(() => apiClient.put(`${B}/${id}/items/${itemId}`, body), 'Failed to update the step'),
  addItem: (id: string, body: { category: OnboardingStage; itemName: string; isMandatory?: boolean; dueDate?: string }) =>
    call<Onboarding>(() => apiClient.post(`${B}/${id}/items`, body), 'Failed to add the step'),
  addDocument: (id: string, body: { documentType: string; documentName: string; isMandatory?: boolean }) =>
    call<Onboarding>(() => apiClient.post(`${B}/${id}/documents`, body), 'Failed to add the document'),
  updateDocument: (id: string, docId: string, body: { action: 'submit' | 'verify' | 'reject'; documentUrl?: string; rejectionReason?: string }) =>
    call<Onboarding>(() => apiClient.put(`${B}/${id}/documents/${docId}`, body), 'Failed to update the document'),
  join: (id: string, actualJoiningDate?: string) =>
    call<Onboarding>(() => apiClient.post(`${B}/${id}/join`, { actualJoiningDate }), 'Failed to record the joining day'),
  cancel: (id: string, reason: string) => call<Onboarding>(() => apiClient.post(`${B}/${id}/cancel`, { reason }), 'Failed to cancel'),
};
