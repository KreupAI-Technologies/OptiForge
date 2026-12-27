import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PrismaService } from '../../prisma/prisma.service';
import { Lead } from '../entities/lead.entity';
import {
  CLOSED_LOST,
  CLOSED_WON,
  opportunityAsDeal,
  opportunityView,
} from '../engines/opportunity-view';

const OPEN_STAGES = ['prospecting', 'qualification', 'proposal', 'negotiation'];

/** Pipeline, won and lost views over crm_opportunities. */
@Injectable()
export class CrmOpportunitiesService {
  constructor(
    private readonly prisma: PrismaService,
    @InjectRepository(Lead)
    private readonly leadRepo: Repository<Lead>,
  ) {}

  private async views(stage: string | { notIn: string[] }) {
    // The Prisma client limits every query to the signed-in user's company.
    const rows = await this.prisma.crmOpportunity.findMany({
      where: { isActive: true, stage },
      include: { contact: true },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((o) => opportunityView(o));
  }

  /** Open opportunities grouped by stage. */
  async getPipeline() {
    const open = await this.views({ notIn: [CLOSED_WON, CLOSED_LOST] });
    const names = [...new Set([...OPEN_STAGES, ...open.map((o) => o.stage as string)])];
    const stages = names.map((stage) => {
      const items = open.filter((o) => o.stage === stage);
      return {
        stage,
        count: items.length,
        totalValue: items.reduce((s, o) => s + o.value, 0),
        weightedValue: items.reduce((s, o) => s + o.weightedValue, 0),
        opportunities: items,
      };
    });
    return {
      stages,
      totalOpportunities: open.length,
      totalPipeline: stages.reduce((s, st) => s + st.totalValue, 0),
      weightedPipeline: stages.reduce((s, st) => s + st.weightedValue, 0),
    };
  }

  private async closed(stage: string) {
    const opportunities = await this.views(stage);
    return {
      count: opportunities.length,
      totalValue: opportunities.reduce((s, o) => s + o.value, 0),
      opportunities,
    };
  }

  getWon() {
    return this.closed(CLOSED_WON);
  }

  getLost() {
    return this.closed(CLOSED_LOST);
  }

  /**
   * Every deal once, for the sales figures: the opportunities, plus the leads
   * that have not become an opportunity.
   */
  async deals() {
    const [opportunities, leads] = await Promise.all([
      this.prisma.crmOpportunity.findMany({ where: { isActive: true } }),
      this.leadRepo.find(),
    ]);
    const known = new Set(opportunities.map((o) => o.id));
    return [
      ...opportunities.map(opportunityAsDeal),
      ...leads.filter((l) => !known.has(l.customFields?.convertedOpportunityId)),
    ];
  }
}
