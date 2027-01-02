// Production planning screens (planning, MRP, BOM, scheduling, settings,
// dies & tools, capacity, quality, work orders): write actions against the
// NestJS production controllers. Raw ORM responses, same as
// ProductionOrphanService, so it uses a plain fetch helper. GAP-23.

import { sessionFetch } from '@/lib/session';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

async function call<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await sessionFetch(`${API_BASE_URL}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    let message = `${res.status} ${res.statusText}`;
    try {
      const err = await res.json();
      const m = err?.message ?? err?.error?.message;
      if (m) message = Array.isArray(m) ? m.join(', ') : String(m);
    } catch {
      /* body was not JSON */
    }
    throw new Error(message);
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

const get = <T = any>(p: string) => call<T>('GET', p);
const post = <T = any>(p: string, b: unknown = {}) => call<T>('POST', p, b);
const put = <T = any>(p: string, b: unknown) => call<T>('PUT', p, b);
const del = (p: string) => call<void>('DELETE', p);

function crud(base: string) {
  return {
    list: () => get<any[]>(base),
    get: (id: string) => get<any>(`${base}/${id}`),
    create: (body: any) => post<any>(base, body),
    update: (id: string, body: any) => put<any>(`${base}/${id}`, body),
    remove: (id: string) => del(`${base}/${id}`),
  };
}

export const ProductionPlanningWiring = {
  lineConfigs: crud('/production/line-configs'),
  shiftDefinitions: crud('/production/shift-definitions'),
  routingTemplates: crud('/production/routing-templates'),
  workCenters: crud('/production/work-center'),
  qualityPlans: crud('/production/quality-plans'),
  masterSchedules: crud('/production/master-schedules'),
  jobSequences: crud('/production/job-sequences'),
  bomVerifications: crud('/production/bom-verifications'),
  boms: crud('/production/bom'),
  routings: crud('/production/routing'),
  productionSchedules: crud('/production/production-schedules'),
  capacityPlans: crud('/production/capacity-plans'),
  shortageRecords: crud('/production/shortage-records'),
  simulationScenarios: crud('/production/simulation-scenarios'),

  // Dies & tools
  dieTools: {
    ...crud('/production/die-tool-assets'),
    issue: (id: string, body: { workOrder?: string; location?: string }) =>
      post<any>(`/production/die-tool-assets/${id}/issue`, body),
    returnTool: (id: string, body: { cyclesUsed?: number; location?: string; condition?: string }) =>
      post<any>(`/production/die-tool-assets/${id}/return`, body),
  },

  // Work orders (controller: production/work-order)
  workOrders: {
    ...crud('/production/work-order'),
    submit: (id: string) => post<any>(`/production/work-order/${id}/submit`),
    release: (id: string) => post<any>(`/production/work-order/${id}/release`),
    start: (id: string) => post<any>(`/production/work-order/${id}/start`),
    hold: (id: string, reason?: string) => post<any>(`/production/work-order/${id}/hold`, { reason }),
    resume: (id: string) => post<any>(`/production/work-order/${id}/resume`),
    complete: (id: string) => post<any>(`/production/work-order/${id}/complete`),
    close: (id: string) => post<any>(`/production/work-order/${id}/close`),
    cancel: (id: string, reason?: string) => post<any>(`/production/work-order/${id}/cancel`, { reason }),
    progress: (id: string, progress: { producedQuantity: number; rejectedQuantity?: number; remarks?: string }) =>
      put<any>(`/production/work-order/${id}/progress`, progress),
  },

  // BOM lifecycle
  submitBom: (id: string) => post<any>(`/production/bom/${id}/submit`),
  approveBom: (id: string) => post<any>(`/production/bom/${id}/approve`),
  submitBomToProcurement: (verificationId: string) =>
    post<{ verification: any; requisitions: any[] }>(
      `/production/bom-verifications/${verificationId}/submit-to-procurement`,
    ),
  copyBom: (id: string, body: { newVersion?: boolean } = {}) => post<any>(`/production/bom/${id}/copy`, body),

  // MRP
  createMrpRun: (body: any) => post<any>('/production/mrp-runs', body),
  executeMrpRun: (id: string) => post<any>(`/production/mrp-runs/${id}/execute`),
  createBulkRequisitions: (body: any) => post<any[]>('/production/mrp/bulk-requisitions', body),
  generateWorkOrdersFromPlan: (body: any) => post<any>('/production/planning/generate-work-orders', body),

  // Scheduling
  optimizeJobSequence: (id: string, body: any = {}) => post<any>(`/production/job-sequences/${id}/optimize`, body),
  optimizeProductionSchedule: (id: string, body: any = {}) =>
    post<any>(`/production/production-schedules/${id}/optimize`, body),

  // Capacity
  capacityUtilization: (id: string) => get<any>(`/production/capacity-plans/${id}/utilization`),
  optimizeCapacityPlan: (id: string, body: any = {}) => post<any>(`/production/capacity-plans/${id}/optimize`, body),

  // Masters for dropdowns
  salesOrders: () => get<any[]>('/sales/orders'),
  items: (search?: string) =>
    get<any>(`/core/items?limit=500${search ? `&search=${encodeURIComponent(search)}` : ''}`),
};

/** Unwraps {data: [...]} / {items: [...]} / [...] list responses. */
export function asList(raw: any): any[] {
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw?.data)) return raw.data;
  if (Array.isArray(raw?.items)) return raw.items;
  if (Array.isArray(raw?.data?.items)) return raw.data.items;
  return [];
}
