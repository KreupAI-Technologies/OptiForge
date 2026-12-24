/**
 * After-sales field service over /after-sales/field-service: jobs (technician
 * visits) scheduled -> assigned -> dispatched -> in progress -> completed,
 * the dispatch board with technician suggestions, day routes per technician,
 * and the technician register. A job raised for a service request drives it
 * (assign, start, resolve).
 */
import { apiClient, call } from './crm-api';
import { currencySign } from '@/lib/currency';

export type FieldJobStatus = 'scheduled' | 'assigned' | 'dispatched' | 'in_progress' | 'completed' | 'cancelled';
export type FieldJobPriority = 'critical' | 'high' | 'medium' | 'low';
export type TechAvailability = 'available' | 'en_route' | 'on_job' | 'off_duty' | 'on_leave';

export const FIELD_STATUS_LABEL: Record<FieldJobStatus, string> = {
  scheduled: 'Unassigned',
  assigned: 'Assigned',
  dispatched: 'Dispatched',
  in_progress: 'On site',
  completed: 'Completed',
  cancelled: 'Cancelled',
};
export const FIELD_STATUS_TONE: Record<FieldJobStatus, string> = {
  scheduled: 'bg-gray-100 text-gray-700',
  assigned: 'bg-indigo-100 text-indigo-700',
  dispatched: 'bg-blue-100 text-blue-700',
  in_progress: 'bg-amber-100 text-amber-700',
  completed: 'bg-green-100 text-green-700',
  cancelled: 'bg-red-100 text-red-700',
};
export const TECH_LABEL: Record<TechAvailability, string> = {
  available: 'Available',
  en_route: 'En route',
  on_job: 'On job',
  off_duty: 'Off duty',
  on_leave: 'On leave',
};
export const TECH_TONE: Record<TechAvailability, string> = {
  available: 'bg-green-100 text-green-700',
  en_route: 'bg-blue-100 text-blue-700',
  on_job: 'bg-amber-100 text-amber-700',
  off_duty: 'bg-gray-100 text-gray-600',
  on_leave: 'bg-purple-100 text-purple-700',
};
export const PRIORITY_TONE: Record<string, string> = {
  critical: 'bg-red-100 text-red-700',
  high: 'bg-orange-100 text-orange-700',
  medium: 'bg-yellow-100 text-yellow-800',
  low: 'bg-gray-100 text-gray-700',
};
export const FIELD_JOB_TYPES = ['repair', 'installation', 'maintenance', 'inspection', 'emergency', 'follow_up'];
export const FIELD_PRIORITIES: FieldJobPriority[] = ['critical', 'high', 'medium', 'low'];
export const TIME_SLOTS = ['08:00-10:00', '10:00-12:00', '12:00-14:00', '14:00-16:00', '16:00-18:00'];

export interface FieldJobPart {
  partNumber?: string;
  description: string;
  quantity: number;
  unitPrice: number;
}
export interface FieldJobEvent {
  at: string;
  by: string;
  action: string;
  from?: string | null;
  to?: string | null;
  note?: string | null;
}

export interface FieldJob {
  id: string;
  jobNumber: string;
  jobType: string;
  status: FieldJobStatus;
  priority: FieldJobPriority;
  serviceRequestId: string | null;
  contractId: string | null;
  customerId: string | null;
  customerName: string;
  customerContact: string | null;
  customerPhone: string | null;
  serviceAddress: string;
  city: string | null;
  gpsCoordinates: string | null;
  siteContactPerson: string | null;
  siteContactPhone: string | null;
  productName: string | null;
  serialNumber: string | null;
  technicianId: string | null;
  technicianName: string | null;
  technicianContact: string | null;
  scheduledDate: string;
  scheduledTimeSlot: string | null;
  estimatedDuration: number | null;
  assignedAt: string | null;
  dispatchedAt: string | null;
  actualStartTime: string | null;
  actualEndTime: string | null;
  actualMinutes: number | null;
  travelTime: number | null;
  travelDistance: string | null;
  routeSequence: number | null;
  workDescription: string | null;
  workPerformed: string | null;
  partsUsed: FieldJobPart[] | null;
  partsCost: string | null;
  laborHours: string | null;
  laborCost: string | null;
  travelCost: string | null;
  otherCharges: string | null;
  totalCost: string | null;
  customerSignature: string | null;
  signoffDate: string | null;
  completionNotes: string | null;
  firstTimeFix: boolean | null;
  followUpRequired: boolean;
  cancellationReason: string | null;
  isBillable: boolean;
  billingStatus: string | null;
  customerRating: number | null;
  customerFeedback: string | null;
  remarks: string | null;
  timeline: FieldJobEvent[];
  isOverdue: boolean;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  serviceRequest?: { id: string; requestNumber: string; status: string; subject: string | null } | null;
}

export interface FieldJobInput {
  serviceRequestId?: string;
  customerId?: string;
  customerName?: string;
  jobType?: string;
  priority?: FieldJobPriority;
  serviceAddress?: string;
  city?: string;
  gpsCoordinates?: string;
  siteContactPerson?: string;
  siteContactPhone?: string;
  productName?: string;
  serialNumber?: string;
  scheduledDate: string;
  scheduledTimeSlot?: string;
  estimatedDuration?: number;
  workDescription?: string;
  isBillable?: boolean;
  technicianId?: string;
}

export interface CompleteFieldJobInput {
  workPerformed: string;
  partsUsed?: FieldJobPart[];
  laborHours?: number;
  laborRate?: number;
  travelCost?: number;
  otherCharges?: number;
  customerSignature?: string;
  customerRating?: number;
  customerFeedback?: string;
  completionNotes?: string;
  followUpRequired?: boolean;
}

export interface Technician {
  id: string;
  technicianCode: string;
  technicianName: string;
  phone: string;
  email: string | null;
  employeeId: string | null;
  skills: string[] | null;
  productExpertise: string[] | null;
  certifications: string[] | null;
  serviceAreas: string[] | null;
  baseLocation: string | null;
  currentLocation: string | null;
  experienceYears: number | null;
  vehicleNumber: string | null;
  availabilityStatus: TechAvailability;
  maxJobsPerDay: number;
  totalJobsCompleted: number;
  averageRating: number | null;
  firstTimeFixRate: number | null;
  isActive: boolean;
  status: string;
}

export interface TechnicianInput {
  technicianName: string;
  phone: string;
  email?: string;
  skills?: string[];
  productExpertise?: string[];
  serviceAreas?: string[];
  baseLocation?: string;
  experienceYears?: number;
  vehicleNumber?: string;
  maxJobsPerDay?: number;
}

export interface TechSuggestion {
  technicianId: string;
  technicianName: string;
  availabilityStatus: TechAvailability;
  load: number;
  distanceKm: number | null;
  full: boolean;
  score: number;
  reasons: string[];
}

export interface DispatchBoard {
  date: string;
  unassigned: Array<FieldJob & { suggestions: TechSuggestion[] }>;
  technicians: Array<Technician & { load: number; capacityLeft: number; jobs: FieldJob[] }>;
}

export interface DayRoute {
  technician: Technician;
  date: string;
  optimised: boolean;
  start: string | null;
  totalKm: number;
  travelMinutes: number;
  workMinutes: number;
  missingCoordinates: number;
  stops: Array<{ sequence: number; legKm: number | null; legMinutes: number | null; job: FieldJob }>;
}

export interface FieldStats {
  total: number;
  byStatus: Record<string, number>;
  today: number;
  unassigned: number;
  inField: number;
  overdue: number;
  completed: number;
  firstTimeFixRate: number | null;
  averageJobMinutes: number;
  averageTravelMinutes: number;
  averageRating: number | null;
  toInvoice: number;
  revenueToInvoice: string;
}

export interface TechPerformance {
  technician: Technician;
  completed: number;
  openJobs: number;
  firstTimeFixRate: number | null;
  averageRating: number | null;
  averageJobMinutes: number;
  ratedJobs: number;
  hoursWorked: number;
  recent: FieldJob[];
}

const base = '/after-sales/field-service';

export const fieldService = {
  list(params: { status?: string; technicianId?: string; customerId?: string; serviceRequestId?: string; from?: string; to?: string; search?: string } = {}) {
    return call<FieldJob[]>(() => apiClient.get(`${base}/jobs`, { params }), 'Failed to load field jobs');
  },
  get(id: string) {
    return call<FieldJob>(() => apiClient.get(`${base}/jobs/${id}`), 'Field job not found');
  },
  create(body: FieldJobInput) {
    return call<FieldJob>(() => apiClient.post(`${base}/jobs`, body), 'Failed to create the job');
  },
  update(id: string, body: Partial<Omit<FieldJobInput, 'serviceRequestId' | 'customerId' | 'customerName' | 'scheduledDate' | 'scheduledTimeSlot' | 'technicianId'>> & { remarks?: string }) {
    return call<FieldJob>(() => apiClient.patch(`${base}/jobs/${id}`, body), 'Failed to save the job');
  },
  remove(id: string) {
    return call<{ deleted: boolean }>(() => apiClient.delete(`${base}/jobs/${id}`), 'Failed to delete the job');
  },
  assign(id: string, technicianId: string, overrideCapacity = false) {
    return call<FieldJob>(() => apiClient.post(`${base}/jobs/${id}/assign`, { technicianId, overrideCapacity }), 'Failed to assign');
  },
  unassign(id: string, note?: string) {
    return call<FieldJob>(() => apiClient.post(`${base}/jobs/${id}/unassign`, { note }), 'Failed to unassign');
  },
  reschedule(id: string, body: { scheduledDate: string; scheduledTimeSlot?: string; reason?: string }) {
    return call<FieldJob>(() => apiClient.post(`${base}/jobs/${id}/reschedule`, body), 'Failed to reschedule');
  },
  dispatch(id: string, note?: string) {
    return call<FieldJob>(() => apiClient.post(`${base}/jobs/${id}/dispatch`, { note }), 'Failed to dispatch');
  },
  start(id: string, location?: string) {
    return call<FieldJob>(() => apiClient.post(`${base}/jobs/${id}/start`, { note: location }), 'Failed to check in');
  },
  complete(id: string, body: CompleteFieldJobInput) {
    return call<FieldJob>(() => apiClient.post(`${base}/jobs/${id}/complete`, body), 'Failed to complete the job');
  },
  cancel(id: string, reason: string) {
    return call<FieldJob>(() => apiClient.post(`${base}/jobs/${id}/cancel`, { reason }), 'Failed to cancel');
  },
  addNote(id: string, note: string) {
    return call<FieldJob>(() => apiClient.post(`${base}/jobs/${id}/notes`, { reason: note }), 'Failed to add the note');
  },
  suggestions(id: string) {
    return call<TechSuggestion[]>(() => apiClient.get(`${base}/jobs/${id}/suggestions`), 'Failed to load suggestions');
  },
  statistics() {
    return call<FieldStats>(() => apiClient.get(`${base}/jobs/statistics`), 'Failed to load statistics');
  },
  dispatchBoard(date: string) {
    return call<DispatchBoard>(() => apiClient.get(`${base}/dispatch-board`, { params: { date } }), 'Failed to load the dispatch board');
  },
  route(technicianId: string, date: string) {
    return call<DayRoute>(() => apiClient.get(`${base}/routes/${technicianId}`, { params: { date } }), 'Failed to load the route');
  },
  optimizeRoute(technicianId: string, date: string) {
    return call<DayRoute>(() => apiClient.post(`${base}/routes/optimize`, { technicianId, date }), 'Failed to plan the route');
  },
  technicians(includeInactive = false) {
    return call<Technician[]>(() => apiClient.get(`${base}/technicians`, { params: { includeInactive } }), 'Failed to load technicians');
  },
  saveTechnician(id: string | null, body: TechnicianInput) {
    return call<Technician>(
      () => (id ? apiClient.put(`${base}/technicians/${id}`, body) : apiClient.post(`${base}/technicians`, body)),
      'Failed to save the technician',
    );
  },
  setTechnicianStatus(id: string, availabilityStatus: TechAvailability, currentLocation?: string) {
    return call<Technician>(
      () => apiClient.post(`${base}/technicians/${id}/status`, { availabilityStatus, currentLocation }),
      'Failed to change the status',
    );
  },
  deactivateTechnician(id: string) {
    return call<{ deactivated: boolean }>(() => apiClient.delete(`${base}/technicians/${id}`), 'Failed to deactivate');
  },
  performance(id: string) {
    return call<TechPerformance>(() => apiClient.get(`${base}/technicians/${id}/performance`), 'Failed to load performance');
  },
};

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** A bare "YYYY-MM-DD" (a visit's booked day) is a local calendar day, not UTC midnight. */
const asDate = (v: string) => new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T00:00:00` : v);
export const fmtDate = (v: string | null | undefined) =>
  v ? asDate(v).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';
export const fmtDateTime = (v: string | null | undefined) =>
  v ? new Date(v).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '-';
export const fmtMoney = (v: string | number | null | undefined) =>
  v == null ? '-' : `${currencySign()}${Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
export const humanise = (s: string | null | undefined) => (s ? s.replace(/_/g, ' ') : '-');
