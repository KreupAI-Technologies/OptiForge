import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AccountSubType, AccountType } from '../entities/chart-of-accounts.entity';
import { CostCenter } from '../entities/cost-accounting.entity';
import { EntryStatus, GeneralLedger } from '../entities/general-ledger.entity';

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

export interface ProfitCenterPerformance {
  id: string;
  code: string;
  name: string;
  managerName: string | null;
  department: string | null;
  location: string | null;
  isActive: boolean;
  /** Cost centers rolled up into this profit center (its children). */
  costCenters: string[];
  revenue: number;
  directCosts: number;
  grossProfit: number;
  grossMargin: number;
  operatingCosts: number;
  netProfit: number;
  netMargin: number;
  postings: number;
}

/**
 * Profit-center results (GAP-23) from the posted ledger: income and expense
 * lines tagged with the profit center's code (or one of its child cost
 * centers). Direct costs are cost-of-goods-sold accounts; the other expenses
 * are operating costs.
 */
@Injectable()
export class ProfitCenterService {
  constructor(private readonly dataSource: DataSource) {}

  async performance(from?: string, to?: string): Promise<ProfitCenterPerformance[]> {
    const centers = await this.dataSource
      .getRepository(CostCenter)
      .find({ order: { costCenterCode: 'ASC' } });
    const profitCenters = centers.filter((c) => c.isProfitCenter);
    if (profitCenters.length === 0) return [];

    const qb = this.dataSource
      .getRepository(GeneralLedger)
      .createQueryBuilder('gl')
      .innerJoin('gl.account', 'a')
      .select('gl.costCenter', 'costCenter')
      .addSelect('a.accountType', 'accountType')
      .addSelect('a.accountSubType', 'accountSubType')
      .addSelect('COALESCE(SUM(gl.creditAmount - gl.debitAmount), 0)', 'net')
      .addSelect('COUNT(*)', 'lines')
      .where('gl.status = :posted', { posted: EntryStatus.POSTED })
      .andWhere('gl.costCenter IS NOT NULL')
      .andWhere('a.accountType IN (:...types)', {
        types: [AccountType.INCOME, AccountType.EXPENSE],
      })
      .groupBy('gl.costCenter')
      .addGroupBy('a.accountType')
      .addGroupBy('a.accountSubType');
    if (from) qb.andWhere('gl.postingDate >= :from', { from });
    if (to) qb.andWhere('gl.postingDate <= :to', { to });
    const rows: Array<{
      costCenter: string;
      accountType: string;
      accountSubType: string;
      net: string;
      lines: string;
    }> = await qb.getRawMany();

    return profitCenters.map((pc) => {
      const members = [pc, ...centers.filter((c) => c.parentCostCenterId === pc.id)];
      const keys = new Set(members.flatMap((c) => [c.costCenterCode, c.id]));
      let revenue = 0;
      let directCosts = 0;
      let operatingCosts = 0;
      let postings = 0;
      for (const r of rows.filter((x) => keys.has(x.costCenter))) {
        const net = Number(r.net);
        postings += Number(r.lines);
        if (r.accountType === AccountType.INCOME) revenue += net;
        else if (r.accountSubType === AccountSubType.COST_OF_GOODS_SOLD) directCosts -= net;
        else operatingCosts -= net;
      }
      const grossProfit = revenue - directCosts;
      const netProfit = grossProfit - operatingCosts;
      return {
        id: pc.id,
        code: pc.costCenterCode,
        name: pc.costCenterName,
        managerName: pc.managerName ?? null,
        department: pc.department ?? null,
        location: pc.location ?? null,
        isActive: pc.isActive,
        costCenters: members.slice(1).map((c) => c.costCenterCode),
        revenue: round2(revenue),
        directCosts: round2(directCosts),
        grossProfit: round2(grossProfit),
        grossMargin: revenue ? round2((grossProfit / revenue) * 100) : 0,
        operatingCosts: round2(operatingCosts),
        netProfit: round2(netProfit),
        netMargin: revenue ? round2((netProfit / revenue) * 100) : 0,
        postings,
      };
    });
  }
}
