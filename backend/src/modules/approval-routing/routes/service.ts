import { PartsRequisitionService } from '../../after-sales-service/services/parts-requisition.service';
import { WarrantiesService } from '../../after-sales-service/warranties/warranties.service';
import { ItilLifecycleService } from '../../support/services/itil-lifecycle.service';
import { ApprovalRoute, list } from '../approval-route';

/** After-sales service and the support desk. */
export const SERVICE_ROUTES: ApprovalRoute[] = [
  {
    type: 'parts-requisition',
    endpoint: 'POST after-sales/parts/requisitions/:id/approve',
    table: 'as_parts_movement',
    where: `r."movementType" = 'requisition'`,
    waiting: ['submitted'],
    number: 'r.reference',
    subject: list('r."customerName"', 'r."jobNumber"', `r."totalItems" || ' parts'`),
    amount: 'r."totalValue"',
    priority: 'r.priority',
    requester: `COALESCE(r.meta->>'createdBy', r.engineer)`,
    requesterName: 'r.engineer',
    url: (id) => `/after-sales-service/parts/requisition/view/${id}`,
    facts: [
      ['Engineer', 'r.engineer'],
      ['Customer', 'r."customerName"'],
      ['Job', 'r."jobNumber"'],
      ['Warehouse', 'r.warehouse'],
      ['Reason', 'r.reason'],
    ],
    approve: (d) => d.get(PartsRequisitionService).approve(d.id, d.actor, d.comment),
    reject: (d) => d.get(PartsRequisitionService).reject(d.id, d.actor, d.comment),
  },
  {
    type: 'warranty-claim',
    endpoint: 'POST after-sales/warranties/claims/:claimId/approve',
    table: 'warranty_claims',
    textId: true,
    waiting: ['submitted', 'under_review'],
    number: 'COALESCE(r."claimNumber", r."claimCode")',
    subject: list('r."customerName"', 'r."productName"', 'r."problemReported"'),
    amount: 'r."totalClaimValue"',
    requester: 'r."createdBy"',
    url: (id) => `/after-sales-service/warranties/claims/${id}`,
    facts: [
      ['Customer', 'r."customerName"'],
      ['Product', list('r."productName"', 'r."serialNumber"')],
      ['Problem', 'COALESCE(r."problemReported", r."issueDescription")'],
      ['Covered amount', 'r."coveredAmount"', 'money'],
    ],
    approve: (d) => d.get(WarrantiesService).approveClaim(d.id, { notes: d.comment }),
    reject: (d) => d.get(WarrantiesService).rejectClaim(d.id, d.comment ?? ''),
  },
  {
    type: 'it-change',
    endpoint: 'POST support/itil/changes/:id/approve',
    table: 'itil_changes',
    textId: true,
    waiting: ['submitted', 'assessment', 'approval'],
    number: 'r."changeNumber"',
    subject: list('r.title', `r."riskLevel" || ' risk'`),
    requester: 'r."requestedBy"',
    url: () => '/support/changes/pending',
    facts: [
      ['Type', 'r."changeType"'],
      ['Impact', 'r.impact'],
      ['Planned start', 'r."plannedStartDate"::date', 'date'],
      ['Reason', 'r.justification'],
      ['Back-out plan', 'r."backoutPlan"'],
    ],
    approve: (d) => d.get(ItilLifecycleService).decideChange(d.id, true, d.comment),
    reject: (d) => d.get(ItilLifecycleService).decideChange(d.id, false, d.comment),
  },
];
