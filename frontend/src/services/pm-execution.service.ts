/**
 * Typed client for the per-project execution and document screens of
 * Project Management (documents + approvals, BOQ/BOM, surveys, procurement,
 * production, QC/packaging, closure). Calls the NestJS backend through the
 * shared axios instance (cookie auth). Errors carry the server's message.
 */
import apiClient from '@/lib/api-client';

/** Pull the backend's message out of an axios error. */
export function apiErrorMessage(err: unknown, fallback = 'Request failed'): string {
  const e = err as { response?: { data?: { message?: unknown } }; message?: string };
  const m = e?.response?.data?.message;
  if (Array.isArray(m)) return m.join(', ');
  if (typeof m === 'string' && m) return m;
  return e?.message || fallback;
}

/** Some controllers wrap results in { success, data }. */
function unwrap<T>(data: unknown): T {
  if (data && typeof data === 'object' && 'data' in (data as Record<string, unknown>) && 'success' in (data as Record<string, unknown>)) {
    return (data as { data: T }).data;
  }
  return data as T;
}

// ---------------------------------------------------------------------------
// Documents + approvals
// ---------------------------------------------------------------------------

export interface DocumentApproval {
  id: string;
  documentId?: string | null;
  documentNumber?: string;
  documentName?: string;
  version?: string;
  documentType?: string;
  projectName?: string;
  sentToClient?: string;
  clientEmail?: string;
  sentDate?: string;
  dueDate?: string;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Expired';
  approvedBy?: string;
  approvalDate?: string;
  signatureUrl?: string;
  comments?: string;
  remindersSent: number;
  requestedBy?: string | null;
  decidedBy?: string | null;
  lastReminderAt?: string | null;
}

export interface RequestApprovalInput {
  documentId?: string;
  documentName?: string;
  documentNumber?: string;
  version?: string;
  projectName?: string;
  sentToClient: string;
  clientEmail: string;
  dueDate?: string;
  comments?: string;
}

export const pmDocumentApprovals = {
  async list(): Promise<DocumentApproval[]> {
    const { data } = await apiClient.get('/project-management/document-approvals');
    return Array.isArray(data) ? data : [];
  },
  async request(input: RequestApprovalInput): Promise<DocumentApproval & { emailSent?: boolean }> {
    const { data } = await apiClient.post('/project-management/document-approvals/request', input);
    return data;
  },
  async approve(id: string, comments?: string, approverName?: string): Promise<DocumentApproval> {
    const { data } = await apiClient.post(`/project-management/document-approvals/${id}/approve`, { comments, approverName });
    return data;
  },
  async reject(id: string, comments: string): Promise<DocumentApproval> {
    const { data } = await apiClient.post(`/project-management/document-approvals/${id}/reject`, { comments });
    return data;
  },
  async remind(id: string): Promise<DocumentApproval & { emailSent?: boolean }> {
    const { data } = await apiClient.post(`/project-management/document-approvals/${id}/remind`, {});
    return data;
  },
};

export { unwrap };

// ---------------------------------------------------------------------------
// Projects (no mock fallback)
// ---------------------------------------------------------------------------

export interface ProjectRef {
  id: string;
  name: string;
  status?: string;
  projectCode?: string;
}

export async function listProjectRefs(): Promise<ProjectRef[]> {
  const { data } = await apiClient.get('/projects');
  const rows = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : [];
  return rows.map((p: Record<string, unknown>) => ({
    id: String(p.id),
    name: String(p.name ?? p.projectName ?? p.id),
    status: p.status as string | undefined,
    projectCode: p.projectCode as string | undefined,
  }));
}

// ---------------------------------------------------------------------------
// Design assets (drawings / renders per project, files in the attachments module)
// ---------------------------------------------------------------------------

export interface DesignAsset {
  id: string;
  projectId: string;
  fileName: string;
  category: 'drawing' | 'render';
  version: number;
  uploadDate: string;
  status: 'pending' | 'approved' | 'rejected';
  thumbnailUrl?: string | null;
  fileUrl?: string | null;
  comments?: string | null;
  isLatest: boolean;
}

export const pmDesignAssets = {
  async list(projectId: string): Promise<DesignAsset[]> {
    const { data } = await apiClient.get('/project-management/design-assets', { params: { projectId } });
    return Array.isArray(data) ? data : [];
  },
  async create(input: Partial<DesignAsset>): Promise<DesignAsset> {
    const { data } = await apiClient.post('/project-management/design-assets', input);
    return data;
  },
  async update(id: string, input: Partial<DesignAsset>): Promise<DesignAsset> {
    const { data } = await apiClient.put(`/project-management/design-assets/${id}`, input);
    return data;
  },
};

// ---------------------------------------------------------------------------
// BOQ workflow (create, lines, import, submit / approve / reject)
// ---------------------------------------------------------------------------

export interface BoqLineInput {
  description: string;
  quantity: number;
  rate: number;
  unit?: string;
  category?: string;
  specifications?: string;
  itemCode?: string;
}

export const pmBoq = {
  async create(projectId: string, name: string) {
    const { data } = await apiClient.post('/api/boq', { projectId, name });
    return data;
  },
  async bulkAdd(boqId: string, items: BoqLineInput[]) {
    const { data } = await apiClient.post(`/api/boq/${boqId}/bulk-items`, { items });
    return data;
  },
  async submit(boqId: string) {
    const { data } = await apiClient.post(`/api/boq/${boqId}/submit`, {});
    return data;
  },
  async approve(boqId: string) {
    const { data } = await apiClient.post(`/api/boq/${boqId}/approve`, {});
    return data;
  },
  async reject(boqId: string, reason: string) {
    const { data } = await apiClient.post(`/api/boq/${boqId}/reject`, { reason });
    return data;
  },
};

// ---------------------------------------------------------------------------
// Project BOM lines
// ---------------------------------------------------------------------------

export interface BomLine {
  id: string;
  projectId: string;
  parentId?: string | null;
  itemId?: string | null;
  name: string;
  sku?: string | null;
  quantity: number;
  uom?: string | null;
  level: number;
  status: string;
  locked?: boolean;
}

export const pmBom = {
  async list(projectId: string): Promise<BomLine[]> {
    const { data } = await apiClient.get('/project-management/bom-items', { params: { projectId } });
    return Array.isArray(data) ? data : [];
  },
  async create(input: Partial<BomLine>): Promise<BomLine> {
    const { data } = await apiClient.post('/project-management/bom-items', input);
    return data;
  },
  async update(id: string, input: Partial<BomLine>): Promise<BomLine> {
    const { data } = await apiClient.put(`/project-management/bom-items/${id}`, input);
    return data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/project-management/bom-items/${id}`);
  },
  async setLocked(projectId: string, locked: boolean) {
    const { data } = await apiClient.post('/project-management/bom-items/lock', { projectId, locked });
    return data;
  },
};

// ---------------------------------------------------------------------------
// Site survey (draft -> submitted)
// ---------------------------------------------------------------------------

export interface SiteSurveyRecord {
  id: string;
  projectId: string;
  performedBy: string;
  date: string;
  status: 'draft' | 'submitted';
  notes?: string | null;
  photoIds: string[];
  measurements: {
    dimensions?: Array<{ label: string; value: string }>;
    plumbingPoints?: Array<{ label: string; location: string }>;
    [k: string]: unknown;
  };
}

export const pmSiteSurvey = {
  async list(projectId: string): Promise<SiteSurveyRecord[]> {
    const { data } = await apiClient.get(`/api/design-verification/surveys/${projectId}`);
    return Array.isArray(data) ? data : [];
  },
  async createDraft(input: Partial<SiteSurveyRecord>): Promise<SiteSurveyRecord> {
    const { data } = await apiClient.post('/api/design-verification/surveys', { ...input, status: 'draft' });
    return data;
  },
  async save(id: string, input: Partial<SiteSurveyRecord>): Promise<SiteSurveyRecord> {
    const { data } = await apiClient.patch(`/api/design-verification/surveys/${id}`, input);
    return data;
  },
  async submit(id: string): Promise<SiteSurveyRecord> {
    const { data } = await apiClient.post(`/api/design-verification/surveys/${id}/submit`, {});
    return data;
  },
};

// ---------------------------------------------------------------------------
// Project closure
// ---------------------------------------------------------------------------

export interface ClosureStatus {
  projectStatus: string;
  snagClearance: boolean;
  tasksComplete: boolean;
  billingCleared: boolean;
  handoverReady: boolean;
  openItems: Array<{ key: string; label: string; open: number }>;
  certificate: null | {
    id: string;
    status: 'pending' | 'signed' | string;
    clientSignatory?: string;
    signatoryTitle?: string;
    signedAt?: string;
    createdAt: string;
  };
}

export const pmClosure = {
  async status(projectId: string): Promise<ClosureStatus> {
    const { data } = await apiClient.get(`/api/project-closure/status/${projectId}`);
    return unwrap<ClosureStatus>(data);
  },
  async initiate(projectId: string, rating?: number, feedback?: string) {
    const { data } = await apiClient.post(`/api/project-closure/initiate/${projectId}`, { rating, feedback });
    return unwrap<{ id: string }>(data);
  },
  async sign(certificateId: string, signatory: string, title: string) {
    const { data } = await apiClient.patch(`/api/project-closure/sign/${certificateId}`, { signatory, title });
    return unwrap(data);
  },
};

/** Create a designer task (used for "Query Designer" from verification). */
export async function createDesignerQuery(input: { name: string; project: string; assignee?: string; targetDate?: string }) {
  const { data } = await apiClient.post('/project-management/designer-tasks', { ...input, status: 'Pending', progress: 0 });
  return data;
}

// ---------------------------------------------------------------------------
// Procurement from a project: purchase requisitions in the procurement module
// ---------------------------------------------------------------------------

export interface RequisitionCandidate {
  key: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  uom: string;
  quantity: number;
  source: 'shortfall' | 'bom';
}

export interface ProjectRequisition {
  id: string;
  prNumber: string;
  prDate: string;
  status: string;
  priority: string;
  totalAmount?: number;
  project?: string;
  items: Array<{ itemName: string; quantity: number; uom: string }>;
}

/** Items the project still needs: stock shortfall of its released BOM, else its BOM lines. */
export async function requisitionCandidates(projectId: string): Promise<RequisitionCandidate[]> {
  // null: the shortfall could not be computed (no released BOM, or the call
  // failed). An empty list with a BOM means stock covers everything, so
  // nothing should be requisitioned.
  const short: any[] | null = await apiClient
    .get(`/api/procurement/pr-shortfall-items/${projectId}/summary`)
    .then((r) => {
      const body = r.data?.hasBom !== undefined ? r.data : r.data?.data;
      if (!body?.hasBom) return null;
      return Array.isArray(body.items) ? body.items : [];
    })
    .catch(() => null);
  if (short) {
    return short.map((s: any) => ({
      key: String(s.id),
      itemId: String(s.itemId),
      itemCode: String(s.itemId),
      itemName: String(s.name),
      uom: String(s.unit || 'NOS'),
      quantity: Number(s.orderQty) || 0,
      source: 'shortfall' as const,
    }));
  }
  const lines = await pmBom.list(projectId);
  const parents = new Set(lines.map((l) => l.parentId).filter(Boolean));
  return lines
    .filter((l) => !parents.has(l.id))
    .map((l) => ({
      key: l.id,
      itemId: l.itemId || l.sku || l.id,
      itemCode: l.sku || l.itemId || l.id.slice(0, 8),
      itemName: l.name,
      uom: l.uom || 'NOS',
      quantity: Number(l.quantity) || 0,
      source: 'bom' as const,
    }));
}

export const pmRequisitions = {
  async listForProject(projectId: string): Promise<ProjectRequisition[]> {
    const { data } = await apiClient.get('/procurement/purchase-requisitions');
    const rows: ProjectRequisition[] = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : [];
    return rows.filter((r) => r.project === projectId);
  },
  /** Create a requisition in the procurement module for the project. */
  async create(input: {
    projectId: string;
    requesterId: string;
    requesterName: string;
    requiredByDate: string;
    priority: 'Low' | 'Medium' | 'High' | 'Urgent';
    purpose: string;
    notes?: string;
    lines: Array<{ itemId: string; itemCode: string; itemName: string; uom: string; quantity: number; unitPrice: number }>;
  }): Promise<ProjectRequisition> {
    const today = new Date().toISOString().slice(0, 10);
    const { data } = await apiClient.post('/procurement/purchase-requisitions', {
      prDate: today,
      requiredByDate: input.requiredByDate,
      priority: input.priority,
      prType: 'Standard',
      requesterId: input.requesterId,
      requesterName: input.requesterName,
      department: 'Projects',
      project: input.projectId,
      purpose: input.purpose,
      ...(input.notes ? { notes: input.notes } : {}),
      items: input.lines.map((l, i) => ({
        lineNumber: i + 1,
        itemId: l.itemId,
        itemCode: l.itemCode,
        itemName: l.itemName,
        description: l.itemName,
        uom: l.uom,
        quantity: l.quantity,
        estimatedUnitPrice: l.unitPrice,
        estimatedTotal: Math.round(l.quantity * l.unitPrice * 100) / 100,
        requiredDate: input.requiredByDate,
      })),
    });
    return data;
  },
  async submit(id: string) {
    const { data } = await apiClient.post(`/procurement/purchase-requisitions/${id}/submit`, {});
    return data;
  },
};

// ---------------------------------------------------------------------------
// Goods receipt against a project purchase order
// ---------------------------------------------------------------------------

export interface ProjectPurchaseOrder {
  id: string;
  poNumber: string;
  vendorName?: string;
  status?: string;
  project?: string;
}

export const pmReceipts = {
  async purchaseOrders(projectId: string): Promise<ProjectPurchaseOrder[]> {
    const { data } = await apiClient.get('/procurement/purchase-orders');
    const rows: ProjectPurchaseOrder[] = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : [];
    return rows.filter((p) => p.project === projectId);
  },
  async create(purchaseOrderId: string, receivedBy: string, deliveryNoteRef: string): Promise<{ id: string; status: string }> {
    const { data } = await apiClient.post('/api/procurement/grn', { purchaseOrderId, receivedBy, deliveryNoteRef });
    return unwrap(data);
  },
  async recordQc(grnId: string, passed: boolean, notes: string) {
    const { data } = await apiClient.patch(`/api/procurement/grn/${grnId}/qc`, { passed, notes });
    return unwrap<{ id: string; status: string; qcPassed: boolean }>(data);
  },
};

// ---------------------------------------------------------------------------
// Production: nesting files
// ---------------------------------------------------------------------------

export const pmNesting = {
  async add(projectId: string, input: { fileName: string; fileType: string; attachmentId: string }) {
    const { data } = await apiClient.post(`/api/production/nesting/${projectId}`, input);
    return data;
  },
  async setStatus(id: string, status: 'pending' | 'approved' | 'obsolete') {
    const { data } = await apiClient.patch(`/api/production/nesting/${id}/status`, { status });
    return data;
  },
};

export interface ProductionLogRow {
  id: string;
  machineId?: string | null;
  operatorId?: string | null;
  operationType: string;
  startTime: string;
  endTime?: string | null;
  yieldCount: number;
  rejectCount: number;
  idleReason?: string | null;
  createdAt: string;
}

export const pmProduction = {
  async logs(projectId: string): Promise<ProductionLogRow[]> {
    const { data } = await apiClient.get(`/api/production/logs/${projectId}`);
    return Array.isArray(data) ? data : [];
  },
  async log(input: {
    projectId: string;
    operationType: string;
    machineId?: string;
    operatorId?: string;
    yieldCount?: number;
    rejectCount?: number;
    idleReason?: string;
  }) {
    const { data } = await apiClient.post('/api/production/log', input);
    return data;
  },
  async oee(machineId: string, days = 7) {
    const end = new Date();
    const start = new Date(end.getTime() - days * 86400000);
    const { data } = await apiClient.get(`/api/production/oee/${encodeURIComponent(machineId)}`, {
      params: { start: start.toISOString(), end: end.toISOString() },
    });
    return data as { availability: number; performance: number; quality: number; oee: number };
  },
};

// ---------------------------------------------------------------------------
// Quality inspections
// ---------------------------------------------------------------------------

export interface InspectionChecklistRow {
  id: string;
  checkPoint: string;
  criteria?: string;
  result: 'Pass' | 'Fail' | 'NA' | 'Pending';
  remarks?: string;
}

export const pmInspections = {
  async listForProject(projectId: string) {
    const { data } = await apiClient.get('/project-management/quality-inspection', { params: { projectId } });
    return (Array.isArray(data) ? data : []) as Array<Record<string, any>>;
  },
  async create(input: Record<string, unknown>) {
    const { data } = await apiClient.post('/project-management/quality-inspection', input);
    return data as Record<string, any>;
  },
  async update(id: string, input: Record<string, unknown>) {
    const { data } = await apiClient.put(`/project-management/quality-inspection/${id}`, input);
    return data as Record<string, any>;
  },
  async addCorrectiveAction(id: string, input: { description: string; responsibleParty?: string; targetDate?: string; severity?: string }) {
    const { data } = await apiClient.post(`/project-management/quality-inspection/${id}/corrective-actions`, input);
    return data as { issue: { issueNumber: string } };
  },
};

/** Plain-text inspection report, downloaded by the browser. */
export function downloadInspectionReport(i: Record<string, any>) {
  const rows: InspectionChecklistRow[] = Array.isArray(i.checklist) ? i.checklist : [];
  const text = [
    `QUALITY INSPECTION REPORT ${i.inspectionNumber ?? ''}`,
    '',
    `Project:     ${i.projectName ?? i.projectId ?? ''}`,
    `Type:        ${i.inspectionType ?? ''}`,
    `Date:        ${i.inspectionDate ?? ''}`,
    `Inspector:   ${i.inspectorName ?? ''}`,
    `Status:      ${i.overallStatus ?? ''}`,
    `Defects:     ${i.defects ?? 0} (critical ${i.criticalDefects ?? 0})`,
    `Signed off:  ${i.signedOff ? `${i.signOffBy ?? ''} ${i.signOffDate ?? ''}` : 'no'}`,
    '',
    'CHECKLIST',
    ...rows.map((r) => `- [${r.result}] ${r.checkPoint}${r.remarks ? ` (${r.remarks})` : ''}`),
    '',
    `Remarks: ${i.remarks ?? ''}`,
  ].join('\n');
  const blob = new Blob([text], { type: 'text/plain' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `${i.inspectionNumber || 'inspection'}.txt`;
  link.click();
  URL.revokeObjectURL(link.href);
}

// ---------------------------------------------------------------------------
// Packaging crates
// ---------------------------------------------------------------------------

export interface CrateRow {
  id: string;
  projectId: string;
  number: string;
  items: number;
  designWeight: number;
  actualWeight?: number | null;
  status: 'Open' | 'Sealed' | 'Mismatch';
}

export const pmCrates = {
  async list(projectId: string): Promise<CrateRow[]> {
    const { data } = await apiClient.get('/project-management/crates', { params: { projectId } });
    return Array.isArray(data) ? data : [];
  },
  async create(projectId: string, designWeight: number): Promise<CrateRow> {
    const { data } = await apiClient.post('/project-management/crates', { projectId, designWeight });
    return data;
  },
  async update(id: string, input: { items?: number; actualWeight?: number | null; designWeight?: number }): Promise<CrateRow> {
    const { data } = await apiClient.put(`/project-management/crates/${id}`, input);
    return data;
  },
  async seal(id: string): Promise<CrateRow> {
    const { data } = await apiClient.post(`/project-management/crates/${id}/seal`, {});
    return data;
  },
};

// ---------------------------------------------------------------------------
// Shop-floor job card print
// ---------------------------------------------------------------------------

/** Opens a printable job card for a production job row. */
export function printJobCard(title: string, job: object) {
  const esc = (v: unknown) =>
    String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
  const rows = Object.entries(job)
    .filter(([, v]) => v === null || ['string', 'number', 'boolean'].includes(typeof v))
    .map(([k, v]) => `<tr><th>${esc(k.replace(/([A-Z])/g, ' $1'))}</th><td>${esc(v)}</td></tr>`)
    .join('');
  const w = window.open('', '_blank', 'width=720,height=800');
  if (!w) return;
  w.document.write(
    `<html><head><title>${esc(title)}</title><style>body{font-family:sans-serif;padding:24px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #ccc;padding:6px 8px;text-align:left;font-size:13px}th{background:#f5f5f5;width:35%;text-transform:capitalize}</style></head>` +
      `<body><h2>${esc(title)}</h2><p>Printed ${esc(new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }))}</p><table>${rows}</table></body></html>`,
  );
  w.document.close();
  w.focus();
  w.print();
}
