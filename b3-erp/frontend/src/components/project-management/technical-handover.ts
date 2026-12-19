import type { ShutterSpecs, TechnicalBriefing, TechnicalDocument } from '@/services/ProjectManagementService';

type Row = Record<string, any>;

const day = (v: unknown) => (v ? String(v).slice(0, 10) : '');

/**
 * Documents the technical team receives at handover: each BOQ version, the
 * latest version of every drawing/render, and the shutter specs. Approved /
 * filled in = Ready; drafts and unapproved assets = Pending; no specs = Missing.
 */
export function technicalDocuments(projectId: string, boqs: Row[], assets: Row[], specs: ShutterSpecs | null): TechnicalDocument[] {
  const docs: TechnicalDocument[] = [];
  for (const b of boqs) {
    docs.push({
      id: `boq:${b.id}`,
      projectId,
      name: b.name || 'BOQ',
      type: 'BOQ',
      status: b.status === 'approved' ? 'Ready' : 'Pending',
      date: day(b.approvedAt ?? b.updatedAt ?? b.createdAt),
    });
  }
  for (const a of assets) {
    if (a.isLatest === false || a.status === 'rejected') continue;
    docs.push({
      id: `asset:${a.id}`,
      projectId,
      name: `${a.fileName}${a.version ? ` (v${a.version})` : ''}`,
      type: a.category === 'render' ? 'Render' : 'Drawing',
      status: a.status === 'approved' ? 'Ready' : 'Pending',
      date: day(a.uploadDate ?? a.createdAt),
    });
  }
  docs.push({
    id: 'spec:shutters',
    projectId,
    name: 'Shutter material specifications',
    type: 'Spec',
    status: specs ? 'Ready' : 'Missing',
    date: '',
  });
  return docs;
}

/** project-management/briefings row -> TechnicalBriefing. */
export function briefingFromRow(r: Row): TechnicalBriefing {
  return {
    id: r.id,
    projectId: r.projectId,
    date: r.briefingDate ?? '',
    time: r.briefingTime ?? '',
    notes: r.minutes ?? '',
    attendees: Array.isArray(r.attendees) ? r.attendees.map(String) : [],
    isCompleted: r.status === 'Completed',
    documents: Array.isArray(r.attachments) ? r.attachments : [],
  };
}

/** TechnicalBriefing -> project-management/briefings body. */
export function briefingToRow(b: TechnicalBriefing): Row {
  return {
    projectId: b.projectId,
    briefingDate: b.date || null,
    briefingTime: b.time || null,
    minutes: b.notes || null,
    attendees: b.attendees,
    status: b.isCompleted ? 'Completed' : 'Scheduled',
    ...(b.documents ? { attachments: b.documents } : {}),
  };
}
