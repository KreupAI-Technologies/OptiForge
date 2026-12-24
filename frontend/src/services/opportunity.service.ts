/**
 * Opportunity Service
 * Handles all opportunity-related API operations for the CRM module
 */

import { crmService, asArray, type CrmOpportunity } from './crm.service';

// ============================================================================
// Interfaces
// ============================================================================

export type OpportunityStage = 'prospecting' | 'qualification' | 'proposal' | 'negotiation' | 'closed_won' | 'closed_lost';

export interface Opportunity {
  id: string;
  name: string;
  account: string;
  stage: OpportunityStage;
  amount: number;
  probability: number;
  expectedCloseDate: string;
  owner: string;
  /** The sales team member the opportunity is assigned to, when picked from the list. */
  ownerId?: string;
  createdAt: string;
  winReason?: string;
  lossReason?: string;
  competitor?: string; currency?: string;
}

export interface CreateOpportunityDto {
  name: string;
  account: string;
  stage?: OpportunityStage;
  amount: number;
  probability: number;
  expectedCloseDate: string;
  owner: string;
}

export interface UpdateOpportunityDto extends Partial<CreateOpportunityDto> {
  ownerId?: string;
  winReason?: string;
  lossReason?: string;
  competitor?: string;
}

export interface OpportunityFilters {
  stage?: OpportunityStage;
  owner?: string;
  search?: string;
  amountMin?: number;
  amountMax?: number;
  probabilityMin?: number;
  probabilityMax?: number;
  closeDateFrom?: string;
  closeDateTo?: string;
  page?: number;
  limit?: number;
}

// ============================================================================
// Mapping between the page shape and the backend (Prisma CrmOpportunity)
// ============================================================================

/**
 * The backend stores the account and the owner as `customerName` / `ownerName`
 * (with optional `customerId` / `ownerId`); the body pipe drops any other key,
 * so `account` / `owner` must be renamed before they are sent.
 */
export function toOpportunityPayload(data: UpdateOpportunityDto): Partial<CrmOpportunity> {
  const out: Partial<CrmOpportunity> = {};
  if (data.name !== undefined) out.name = data.name;
  if (data.account !== undefined) out.customerName = data.account;
  if (data.owner !== undefined) out.ownerName = data.owner;
  if (data.ownerId !== undefined) out.ownerId = data.ownerId;
  if (data.stage !== undefined) out.stage = data.stage;
  if (data.amount !== undefined) out.amount = data.amount;
  if (data.probability !== undefined) out.probability = data.probability;
  if (data.expectedCloseDate !== undefined) {
    out.expectedCloseDate = data.expectedCloseDate || undefined;
  }
  if (data.winReason !== undefined) out.winReason = data.winReason;
  if (data.lossReason !== undefined) out.lossReason = data.lossReason;
  if (data.competitor !== undefined) out.competitor = data.competitor;
  return out;
}

/** A backend opportunity row in the shape the opportunity pages render. */
export function fromCrmOpportunity(row: CrmOpportunity): Opportunity {
  return {
    id: row.id,
    name: row.name ?? '',
    account: row.customerName ?? '',
    stage: (row.stage ?? 'prospecting') as OpportunityStage,
    amount: Number(row.amount ?? 0),
    probability: Number(row.probability ?? 0),
    expectedCloseDate: row.expectedCloseDate ? String(row.expectedCloseDate).slice(0, 10) : '',
    owner: row.ownerName ?? '',
    ownerId: row.ownerId ?? undefined,
    createdAt: row.createdAt ? String(row.createdAt).slice(0, 10) : '',
    winReason: row.winReason ?? undefined,
    lossReason: row.lossReason ?? undefined,
    competitor: row.competitor ?? undefined,
  };
}

// ============================================================================
// Opportunity Service Class
// ============================================================================

export class OpportunityService {
  /** All opportunities; stage and search are filtered by the backend, owner here (the backend filters by owner id). */
  static async getAllOpportunities(filters?: OpportunityFilters): Promise<Opportunity[]> {
    const rows = asArray<CrmOpportunity>(
      await crmService.opportunities.getAll({ stage: filters?.stage, search: filters?.search }),
    );
    const list = rows.map(fromCrmOpportunity);
    return filters?.owner ? list.filter((o) => o.owner === filters.owner) : list;
  }

  static async getOpportunityById(id: string): Promise<Opportunity> {
    const row = await crmService.opportunities.getById(id);
    if (!row) throw new Error('Opportunity not found');
    return fromCrmOpportunity(row);
  }

  static async createOpportunity(data: CreateOpportunityDto): Promise<Opportunity> {
    const row = await crmService.opportunities.create(toOpportunityPayload(data));
    return fromCrmOpportunity(row);
  }

  static async updateOpportunity(id: string, data: UpdateOpportunityDto): Promise<Opportunity> {
    const row = await crmService.opportunities.update(id, toOpportunityPayload(data));
    return fromCrmOpportunity(row);
  }

  /** Soft delete (the backend marks the row inactive). */
  static async deleteOpportunity(id: string): Promise<void> {
    await crmService.opportunities.delete(id);
  }
}

export const opportunityService = OpportunityService;
