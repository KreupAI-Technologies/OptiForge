/**
 * Support (CMDB) assets: hardware and software records, maintenance jobs,
 * movements between places and people, retirement, licence counts and
 * contract renewal. Backed by /support/assets/* on the NestJS backend.
 */
import { apiClient, call } from './crm-api';
import type { SupportHardwareAssetRecord, SupportSoftwareAssetRecord } from './support.service';

export type { SupportHardwareAssetRecord, SupportSoftwareAssetRecord };

export interface MaintenanceRecord {
  id: string;
  maintenanceNumber: string;
  assetId: string;
  assetTag: string | null;
  assetName: string | null;
  assetCategory: string | null;
  maintenanceType: string;
  priority: string;
  status: 'Scheduled' | 'In Progress' | 'Completed' | 'Cancelled';
  frequency: string;
  dueDate: string;
  description: string | null;
  estimatedDuration: string | null;
  estimatedCost: number;
  actualCost: number | null;
  technician: string | null;
  team: string | null;
  contactEmail: string | null;
  notes: string | null;
  startedAt: string | null;
  completedAt: string | null;
  downtimeMinutes: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface MaintenanceInput {
  assetId: string;
  maintenanceType?: string;
  priority?: string;
  frequency?: string;
  dueDate: string;
  description?: string;
  estimatedDuration?: string;
  estimatedCost?: number;
  technician?: string;
  team?: string;
  contactEmail?: string;
}

export interface AssetPlace {
  location?: string;
  building?: string;
  floor?: string;
  room?: string;
  person?: string;
  department?: string;
  email?: string;
}

export interface MovementRecord {
  id: string;
  movementNumber: string;
  assetId: string;
  assetTag: string | null;
  assetName: string | null;
  movementType: string;
  status: 'Pending' | 'In Transit' | 'Completed' | 'Cancelled';
  fromPlace: AssetPlace | null;
  toPlace: AssetPlace | null;
  requestedBy: string | null;
  requestedByDepartment: string | null;
  scheduledDate: string | null;
  notes: string | null;
  startedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdAt: string;
}

export interface MovementInput {
  assetId: string;
  movementType: string;
  toPlace: AssetPlace;
  requestedBy?: string;
  requestedByDepartment?: string;
  scheduledDate?: string;
  notes?: string;
}

export const MAINTENANCE_TYPES = ['Preventive', 'Corrective', 'Predictive', 'Emergency'];
export const MAINTENANCE_PRIORITIES = ['Critical', 'High', 'Medium', 'Low'];
export const MAINTENANCE_FREQUENCIES = ['One-time', 'Weekly', 'Monthly', 'Quarterly', 'Semi-Annual', 'Annual'];
export const MOVEMENT_TYPES = ['Transfer', 'Assignment', 'Return', 'Maintenance', 'Storage', 'Disposal'];
export const HARDWARE_CATEGORIES = ['Desktop', 'Laptop', 'Server', 'Printer', 'Network Device', 'Storage', 'Other'];
export const HARDWARE_STATUSES = ['Active', 'In Use', 'In Storage', 'Under Maintenance', 'Retired', 'Disposed'];
export const HARDWARE_CONDITIONS = ['Excellent', 'Good', 'Fair', 'Poor'];

const base = '/support/assets';

export const supportAssets = {
  hardware: {
    list: () => call<SupportHardwareAssetRecord[]>(() => apiClient.get(`${base}/hardware`), 'Could not load hardware assets'),
    create: (body: Partial<SupportHardwareAssetRecord>) =>
      call<SupportHardwareAssetRecord>(() => apiClient.post(`${base}/hardware`, body), 'Could not create the asset'),
    update: (id: string, body: Partial<SupportHardwareAssetRecord>) =>
      call<SupportHardwareAssetRecord>(() => apiClient.put(`${base}/hardware/${id}`, body), 'Could not save the asset'),
    retire: (id: string, reason: string, status: 'Retired' | 'Disposed' = 'Retired') =>
      call<SupportHardwareAssetRecord>(
        () => apiClient.post(`${base}/lifecycle/hardware/${id}/retire`, { reason, status }),
        'Could not retire the asset',
      ),
  },
  software: {
    list: () => call<SupportSoftwareAssetRecord[]>(() => apiClient.get(`${base}/software`), 'Could not load software'),
    create: (body: Partial<SupportSoftwareAssetRecord>) =>
      call<SupportSoftwareAssetRecord>(() => apiClient.post(`${base}/software`, body), 'Could not create the software record'),
    update: (id: string, body: Partial<SupportSoftwareAssetRecord>) =>
      call<SupportSoftwareAssetRecord>(() => apiClient.put(`${base}/software/${id}`, body), 'Could not save the software record'),
    setLicenses: (id: string, total: number, used: number) =>
      call<SupportSoftwareAssetRecord>(
        () => apiClient.put(`${base}/lifecycle/software/${id}/licenses`, { total, used }),
        'Could not update licences',
      ),
    renew: (id: string, months: number, costPerLicense?: number) =>
      call<SupportSoftwareAssetRecord>(
        () => apiClient.post(`${base}/lifecycle/software/${id}/renew`, { months, costPerLicense }),
        'Could not renew the contract',
      ),
  },
  maintenance: {
    list: (assetId?: string) =>
      call<MaintenanceRecord[]>(
        () => apiClient.get(`${base}/maintenance-schedules`, { params: assetId ? { assetId } : {} }),
        'Could not load maintenance schedules',
      ),
    schedule: (body: MaintenanceInput) =>
      call<MaintenanceRecord>(() => apiClient.post(`${base}/maintenance-schedules`, body), 'Could not schedule maintenance'),
    update: (id: string, body: Partial<Omit<MaintenanceInput, 'assetId'>>) =>
      call<MaintenanceRecord>(() => apiClient.put(`${base}/maintenance-schedules/${id}`, body), 'Could not save the schedule'),
    start: (id: string) =>
      call<MaintenanceRecord>(() => apiClient.post(`${base}/maintenance-schedules/${id}/start`), 'Could not start maintenance'),
    complete: (id: string, body: { actualCost?: number; downtimeMinutes?: number; notes?: string }) =>
      call<MaintenanceRecord>(
        () => apiClient.post(`${base}/maintenance-schedules/${id}/complete`, body),
        'Could not complete maintenance',
      ),
    cancel: (id: string, reason?: string) =>
      call<MaintenanceRecord>(
        () => apiClient.post(`${base}/maintenance-schedules/${id}/cancel`, { reason }),
        'Could not cancel maintenance',
      ),
  },
  movements: {
    list: (assetId?: string) =>
      call<MovementRecord[]>(
        () => apiClient.get(`${base}/movements`, { params: assetId ? { assetId } : {} }),
        'Could not load asset movements',
      ),
    create: (body: MovementInput) =>
      call<MovementRecord>(() => apiClient.post(`${base}/movements`, body), 'Could not create the movement'),
    start: (id: string) => call<MovementRecord>(() => apiClient.post(`${base}/movements/${id}/start`), 'Could not start the movement'),
    complete: (id: string) =>
      call<MovementRecord>(() => apiClient.post(`${base}/movements/${id}/complete`), 'Could not complete the movement'),
    cancel: (id: string, reason?: string) =>
      call<MovementRecord>(() => apiClient.post(`${base}/movements/${id}/cancel`, { reason }), 'Could not cancel the movement'),
  },
};

/** Whole days from today to an ISO date (negative when past). */
export function daysUntil(date: string | null | undefined): number | null {
  if (!date) return null;
  const t = new Date(`${date.slice(0, 10)}T00:00:00`).getTime();
  if (Number.isNaN(t)) return null;
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((t - start) / 86400000);
}

/** Age, remaining life and straight-line depreciation from the purchase date and expected life. */
export function lifecycleOf(a: SupportHardwareAssetRecord) {
  const bought = a.purchase?.date ? new Date(a.purchase.date).getTime() : NaN
  const lifeYears = parseFloat(a.lifecycle?.expectedLife ?? '') || 5
  if (Number.isNaN(bought)) return { age: '—', remaining: '—', depreciation: 0, bookValue: a.purchase?.cost ?? 0, ageYears: null as number | null }
  const ageYears = Math.max(0, (Date.now() - bought) / (365.25 * 86400000))
  const depreciation = Math.min(100, Math.round((ageYears / lifeYears) * 100))
  const cost = a.purchase?.cost ?? 0
  return {
    age: `${ageYears.toFixed(1)} years`,
    remaining: `${Math.max(0, lifeYears - ageYears).toFixed(1)} years`,
    depreciation,
    bookValue: Math.round(cost * (1 - depreciation / 100)),
    ageYears,
  }
}

