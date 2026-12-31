/**
 * Maps the NestJS quality module's records (quality/ncr, quality/capa,
 * quality/inspection) onto the richer shapes the quality pages render, and the
 * pages' create forms back onto the backend DTOs. The backend keeps its own
 * enum spellings (e.g. CAPA 'In Progress', inspection 'Completed'); the pages
 * use the lower-case enums in the service files.
 */

type Raw = Record<string, any>;

const lower = (v: unknown) => String(v ?? '').trim().toLowerCase();

// ---------------------------------------------------------------- NCR

/** Backend NCR status -> page status. 'in-progress' is the legacy catch-all. */
export function ncrStatusFromApi(status: unknown): string {
  const s = lower(status);
  if (s === 'in-progress') return 'under_review';
  return s || 'open';
}

const NCR_SOURCE_TYPES = ['inspection', 'production', 'customer', 'supplier', 'audit', 'internal'];

export function ncrFromApi<T = any>(raw: Raw | null | undefined): T {
  const r = raw ?? {};
  const source = String(r.source ?? '');
  const sourceType = NCR_SOURCE_TYPES.find((t) => lower(source).includes(t)) ?? 'internal';
  return {
    ...r,
    status: ncrStatusFromApi(r.status),
    severity: lower(r.severity) || 'minor',
    sourceType: r.sourceType ?? sourceType,
    sourceReference: r.sourceReference ?? source,
    discoveredLocation: r.discoveredLocation ?? source,
    discoveredByName: r.discoveredByName ?? r.reportedBy ?? '',
    discoveredBy: r.discoveredBy ?? r.reportedBy ?? '',
    assignedTo: r.assignedTo ?? undefined,
    reportedDate: r.reportedDate ?? r.createdAt,
    closureNotes: r.closureNotes ?? r.resolution ?? undefined,
    containmentActions: r.containmentActions ?? [],
    dispositions: r.dispositions ?? [],
    defects: r.defects ?? [],
    attachments: r.attachments ?? [],
  } as T;
}

/** Page create form (CreateNCRDto in ncr.service) -> backend CreateNCRDto. */
export function ncrCreateToApi(d: Raw): Raw {
  const where = [d.discoveredLocation, d.workstation, d.processStep].filter(Boolean).join(' / ');
  const product = [d.productCode, d.productName].filter(Boolean).join(' ');
  const details = [
    d.description,
    product && `Product: ${product}`,
    d.batchNumber && `Batch: ${d.batchNumber}`,
    d.lotNumber && `Lot: ${d.lotNumber}`,
    d.affectedQuantity ? `Affected quantity: ${d.affectedQuantity} of ${d.totalQuantity ?? '?'}` : '',
    d.category && `Category: ${d.category}`,
    d.priority && `Priority: ${d.priority}`,
  ]
    .filter(Boolean)
    .join('\n');
  return {
    title: d.title,
    description: details || d.title,
    severity: lower(d.severity) || 'minor',
    source: [d.sourceType, where].filter(Boolean).join(': ') || 'internal',
    reportedBy: d.discoveredByName || d.discoveredBy || 'unknown',
    reportedDate: String(d.reportedDate || new Date().toISOString()).slice(0, 10),
    ...(d.assignedTo ? { assignedTo: d.assignedTo } : {}),
  };
}

// ---------------------------------------------------------------- CAPA

const CAPA_STATUS: Record<string, string> = {
  draft: 'draft',
  submitted: 'pending_approval',
  approved: 'approved',
  'in progress': 'in_progress',
  implemented: 'implementation',
  'pending verification': 'verification',
  verified: 'effectiveness_review',
  closed: 'closed',
  rejected: 'rejected',
  cancelled: 'cancelled',
};

export function capaStatusFromApi(status: unknown): string {
  const s = lower(status);
  return CAPA_STATUS[s] ?? s.replace(/\s+/g, '_');
}

const CAPA_TYPE: Record<string, string> = { corrective: 'corrective', preventive: 'preventive', combined: 'both' };
const CAPA_TYPE_TO_API: Record<string, string> = { corrective: 'Corrective', preventive: 'Preventive', both: 'Combined' };
const CAPA_PRIORITY_TO_API: Record<string, string> = {
  critical: 'Critical',
  urgent: 'Urgent',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

export function capaFromApi<T = any>(raw: Raw | null | undefined): T {
  const r = raw ?? {};
  const rca = r.rootCauseAnalysis;
  return {
    ...r,
    status: capaStatusFromApi(r.status),
    type: CAPA_TYPE[lower(r.capaType ?? r.type)] ?? 'both',
    priority: lower(r.priority) || 'medium',
    source: r.source ?? (r.ncrId ? 'ncr' : lower(r.sourceType) || 'other'),
    rootCauseAnalysis:
      typeof rca === 'string' ? { rootCause: rca, method: 'other', analysisDate: r.createdAt } : rca ?? undefined,
    targetCompletionDate: r.targetCompletionDate ?? r.targetDate,
    initiatedDate: r.initiatedDate ?? r.initiatedAt ?? r.createdAt,
    actualCompletionDate: r.actualCompletionDate ?? r.closedAt ?? undefined,
    overallProgress: Number(r.overallProgress ?? r.progressPercentage ?? 0),
    effectivenessVerified: Boolean(r.effectivenessVerified ?? r.isEffective),
    ownerName: r.ownerName ?? '',
    ownerId: r.ownerId ?? '',
    actions: r.actions ?? [],
    approvals: r.approvals ?? [],
    effectivenessReviews: r.effectivenessReviews ?? [],
    attachments: r.attachments ?? [],
  } as T;
}

/** Page CAPA form -> backend CreateCAPADto (number generated by the backend). */
export function capaCreateToApi(d: Raw): Raw {
  const rca = d.rootCauseAnalysis;
  const actions: Raw[] = Array.isArray(d.actions) ? d.actions : [];
  const actionPlan =
    d.actionPlan ||
    actions.map((a, i) => `${i + 1}. ${a.description ?? a.title ?? ''}`).join('\n') ||
    'To be defined';
  return {
    title: d.title,
    description: d.description || d.title,
    priority: CAPA_PRIORITY_TO_API[lower(d.priority)] ?? 'Medium',
    capaType: CAPA_TYPE_TO_API[lower(d.type ?? d.capaType)] ?? 'Combined',
    problemStatement: d.problemStatement || d.description || d.title,
    rootCauseAnalysis:
      (typeof rca === 'string' ? rca : rca?.rootCause) || 'Root cause analysis pending',
    actionPlan,
    targetDate: String(d.targetCompletionDate ?? d.targetDate ?? new Date().toISOString()).slice(0, 10),
    ...(d.ncrId ? { ncrId: d.ncrId } : {}),
    ...(d.ncrNumber ? { ncrNumber: d.ncrNumber } : {}),
    ...(d.ownerId ? { ownerId: d.ownerId } : {}),
    ...(d.ownerName ? { ownerName: d.ownerName } : {}),
    ...(d.notes ? { notes: d.notes } : {}),
  };
}

// ---------------------------------------------------------------- Inspection

const INSPECTION_STATUS: Record<string, string> = {
  draft: 'draft',
  scheduled: 'scheduled',
  'in progress': 'in_progress',
  'on hold': 'in_progress',
  completed: 'pending_review',
  approved: 'approved',
  rejected: 'rejected',
  cancelled: 'cancelled',
};

export function inspectionStatusFromApi(status: unknown): string {
  const s = lower(status);
  return INSPECTION_STATUS[s] ?? s.replace(/\s+/g, '_');
}

const INSPECTION_TYPE: Record<string, string> = {
  incoming: 'incoming',
  'in-process': 'in_process',
  final: 'final',
  'first article': 'first_article',
  periodic: 'periodic',
  supplier: 'supplier',
  random: 'in_process',
  audit: 'periodic',
};
const INSPECTION_TYPE_TO_API: Record<string, string> = {
  incoming: 'Incoming',
  in_process: 'In-Process',
  final: 'Final',
  first_article: 'First Article',
  periodic: 'Periodic',
  supplier: 'Supplier',
  customer: 'Final',
};

const INSPECTION_RESULT: Record<string, string> = {
  passed: 'pass',
  failed: 'fail',
  'conditionally accepted': 'conditional',
  pending: 'pending',
  'not applicable': 'pending',
};
export const INSPECTION_RESULT_TO_API: Record<string, string> = {
  pass: 'Passed',
  fail: 'Failed',
  conditional: 'Conditionally Accepted',
};

export function inspectionFromApi<T = any>(raw: Raw | null | undefined): T {
  const r = raw ?? {};
  return {
    ...r,
    status: inspectionStatusFromApi(r.status),
    type: INSPECTION_TYPE[lower(r.inspectionType ?? r.type)] ?? lower(r.inspectionType ?? r.type),
    overallResult: INSPECTION_RESULT[lower(r.result ?? r.overallResult)] ?? 'pending',
    productName: r.productName ?? r.itemName ?? '',
    productCode: r.productCode ?? r.itemCode ?? '',
    workOrderId: r.workOrderNumber ?? r.workOrderId ?? undefined,
    inspectorName: r.inspectorName ?? r.inspectedByName ?? r.assignedToName ?? '',
    location: r.location ?? r.inspectionLocation ?? undefined,
    startedAt: r.startedAt ?? r.actualStartTime ?? undefined,
    completedAt: r.completedAt ?? r.actualEndTime ?? undefined,
    totalQuantity: Number(r.totalQuantity ?? r.lotQuantity ?? 0),
    sampledQuantity: Number(r.sampledQuantity ?? r.sampleSize ?? 0),
    passedQuantity: Number(r.passedQuantity ?? r.acceptedQuantity ?? 0),
    failedQuantity: Number(r.failedQuantity ?? r.rejectedQuantity ?? 0),
    defectSummary: r.defectSummary ?? {
      critical: Number(r.criticalDefects ?? 0),
      major: Number(r.majorDefects ?? 0),
      minor: Number(r.minorDefects ?? 0),
      cosmetic: 0,
      total: Number(r.totalDefects ?? 0),
    },
    notes: r.notes ?? r.rejectionReason ?? undefined,
    checkpoints: r.checkpoints ?? [],
    attachments: r.attachments ?? [],
  } as T;
}

/** Page inspection form (CreateInspectionDto in inspection.service) -> backend DTO. */
const INSPECTION_PRIORITY_TO_API: Record<string, string> = {
  low: 'Low',
  medium: 'Normal',
  normal: 'Normal',
  high: 'High',
  urgent: 'Urgent',
  critical: 'Critical',
};

export function inspectionCreateToApi(d: Raw): Raw {
  const type = lower(d.type ?? d.inspectionType);
  const code = d.productCode || d.productId || 'UNSPECIFIED';
  const out: Raw = {
    inspectionName: d.inspectionName || `${INSPECTION_TYPE_TO_API[type] ?? 'Final'} inspection - ${d.productName || code}`,
    inspectionType: INSPECTION_TYPE_TO_API[type] ?? 'Final',
    itemCode: code,
    itemName: d.productName || code,
    lotQuantity: Number(d.totalQuantity ?? d.lotQuantity ?? 0),
    sampleSize: Number(d.sampledQuantity ?? d.sampleSize ?? 0),
    scheduledDate: new Date(d.scheduledDate ?? Date.now()).toISOString().slice(0, 10),
  };
  const priority = INSPECTION_PRIORITY_TO_API[lower(d.priority)];
  if (priority) out.priority = priority;
  if (d.productId) out.itemId = d.productId;
  if (d.batchNumber) out.batchNumber = d.batchNumber;
  if (d.lotNumber) out.lotNumber = d.lotNumber;
  if (d.workOrderId) out.workOrderId = d.workOrderId;
  if (d.workOrderNumber) out.workOrderNumber = d.workOrderNumber;
  if (d.inspectorId) out.assignedToId = d.inspectorId;
  if (d.inspectorName) out.assignedToName = d.inspectorName;
  const location = [d.location, d.workstation].filter(Boolean).join(' / ');
  if (location) out.inspectionLocation = location;
  if (d.notes) out.notes = d.notes;
  return out;
}

/** Re-key backend counts (keyed by backend enum values) with page enum values. */
export function rekey(counts: Record<string, number> | undefined, map: (k: string) => string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(counts ?? {})) {
    const key = map(k);
    out[key] = (out[key] ?? 0) + (Number(v) || 0);
  }
  return out;
}

export const capaTypeFromApi = (t: string) => CAPA_TYPE[lower(t)] ?? lower(t);
export const inspectionTypeFromApi = (t: string) => INSPECTION_TYPE[lower(t)] ?? lower(t);
export const inspectionResultFromApi = (t: string) => INSPECTION_RESULT[lower(t)] ?? lower(t);
