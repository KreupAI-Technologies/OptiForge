import { Lead, LeadStatus } from '../entities/lead.entity';

/**
 * The opportunity a lead becomes when sales decides it is worth pursuing.
 * The lead keeps a pointer (customFields.convertedOpportunityId) so it is
 * converted once.
 */
export function leadToOpportunity(lead: Lead) {
  const person = [lead.firstName, lead.lastName].filter(Boolean).join(' ').trim();
  const name = [lead.company, person].filter(Boolean).join(' - ') || 'Opportunity from lead';
  return {
    name,
    description: lead.description ?? null,
    customerName: lead.company ?? null,
    stage: 'qualification',
    probability: Number.isFinite(Number(lead.probability)) ? Number(lead.probability) : 50,
    amount: Number(lead.estimatedValue) || 0,
    expectedCloseDate: lead.estimatedCloseDate ? new Date(lead.estimatedCloseDate) : null,
    leadSource: lead.leadSource ?? null,
    ownerName: lead.assignedTo ?? null,
    tags: Array.isArray(lead.tags) ? lead.tags : [],
    customFields: {
      leadId: lead.id,
      contactName: person || null,
      contactEmail: lead.email ?? null,
      contactPhone: lead.phone ?? lead.mobile ?? null,
      productInterest: lead.productInterest ?? [],
    },
    companyId: lead.companyId,
  };
}

/** Why a lead can't be converted, or null when it can. */
export function conversionBlocker(lead: Lead): string | null {
  if ((lead.customFields as any)?.convertedOpportunityId) return 'This lead was already converted';
  if (lead.status === LeadStatus.LOST) return 'A lost lead cannot be converted';
  return null;
}

/** Status after conversion: early leads become qualified, later ones keep theirs. */
export function statusAfterConversion(status: LeadStatus): LeadStatus {
  return status === LeadStatus.NEW || status === LeadStatus.CONTACTED
    ? LeadStatus.QUALIFIED
    : status;
}
