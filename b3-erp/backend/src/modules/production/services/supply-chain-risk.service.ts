import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SupplyChainRisk, RiskLevel, RiskCategory } from '../entities/supply-chain-risk.entity';
import { ProductionPlanningActionsService } from './production-planning-actions.service';
import { TenantContext } from '../../../common/tenancy/tenant-context';

export interface ApproveReorderInput {
  quantity: number;
  itemCode?: string;
  itemName?: string;
  preferredVendor?: string;
  description?: string;
}

@Injectable()
export class SupplyChainRiskService {
  constructor(
    @InjectRepository(SupplyChainRisk)
    private readonly supplyChainRiskRepository: Repository<SupplyChainRisk>,
    private readonly planningActions: ProductionPlanningActionsService,
  ) {}

  /**
   * Approves the reorder suggestion for one of a risk's affected items: raises
   * a purchase requisition and records it on the risk, so the suggestion is
   * settled for everyone and survives reloads. Runs under a lock on the risk
   * row; a second approval (a double click, another user) finds the first
   * one's requisition and raises nothing.
   */
  async approveReorder(
    id: string,
    itemId: string,
    input: ApproveReorderInput,
  ): Promise<{
    created: boolean;
    requisitionId?: string;
    requisitionNumber?: string;
    risk: SupplyChainRisk;
  }> {
    const quantity = Number(input?.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new BadRequestException('quantity must be a positive number');
    }
    return this.supplyChainRiskRepository.manager.transaction(async (m) => {
      const risk = await m
        .getRepository(SupplyChainRisk)
        .findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!risk) throw new NotFoundException(`Supply Chain Risk with ID ${id} not found`);
      const item = (risk.affectedItems ?? []).find((i) => i.itemId === itemId);
      if (!item) throw new NotFoundException(`Item ${itemId} is not affected by this risk`);
      const settled = (risk.mitigationActions ?? []).find((a) => a.reorderItemId === itemId);
      if (settled) {
        if (settled.effectiveness !== 'requisitioned') {
          throw new BadRequestException(`The reorder of ${item.itemName} was already dismissed`);
        }
        return {
          created: false,
          requisitionId: settled.requisitionId,
          requisitionNumber: settled.requisitionNumber,
          risk,
        };
      }
      const ctx = TenantContext.current();
      const who = ctx?.username || ctx?.userId || 'system';
      const [pr] = await this.planningActions.createBulkRequisitions(
        {
          items: [
            {
              itemId,
              itemCode: input.itemCode || itemId,
              itemName: input.itemName || item.itemName,
              quantity,
              preferredVendor: input.preferredVendor || undefined,
              description: input.description,
            },
          ],
          sourceReference: `Supply-chain risk: ${risk.riskName}`,
          department: 'Production',
          requesterId: ctx?.userId,
          requesterName: ctx?.username,
          createdBy: who,
        },
        m,
      );
      risk.mitigationActions = [
        ...(risk.mitigationActions ?? []),
        {
          action: `Reorder of ${quantity} x ${item.itemName} raised as ${pr.prNumber}`,
          owner: who,
          dueDate: new Date(),
          status: 'completed',
          effectiveness: 'requisitioned',
          reorderItemId: itemId,
          requisitionId: pr.id,
          requisitionNumber: pr.prNumber,
        },
      ];
      const saved = await m.getRepository(SupplyChainRisk).save(risk);
      return { created: true, requisitionId: pr.id, requisitionNumber: pr.prNumber, risk: saved };
    });
  }

  async create(createDto: Partial<SupplyChainRisk>): Promise<SupplyChainRisk> {
    const record = this.supplyChainRiskRepository.create(createDto);
    record.overallRiskScore =
      (Number(createDto.probabilityScore) + Number(createDto.impactScore)) / 2;
    record.riskLevel = this.calculateRiskLevel(record.overallRiskScore);
    return this.supplyChainRiskRepository.save(record);
  }

  private calculateRiskLevel(score: number): RiskLevel {
    if (score >= 80) return 'critical';
    if (score >= 60) return 'high';
    if (score >= 40) return 'medium';
    return 'low';
  }

  async findAll(filters?: {
    companyId?: string;
    riskLevel?: RiskLevel;
    category?: RiskCategory;
    status?: string;
    isActive?: boolean;
  }): Promise<SupplyChainRisk[]> {
    const query = this.supplyChainRiskRepository.createQueryBuilder('risk');

    if (filters?.companyId) {
      query.andWhere('risk.companyId = :companyId', { companyId: filters.companyId });
    }
    if (filters?.riskLevel) {
      query.andWhere('risk.riskLevel = :riskLevel', { riskLevel: filters.riskLevel });
    }
    if (filters?.category) {
      query.andWhere('risk.category = :category', { category: filters.category });
    }
    if (filters?.status) {
      query.andWhere('risk.status = :status', { status: filters.status });
    }
    if (filters?.isActive !== undefined) {
      query.andWhere('risk.isActive = :isActive', { isActive: filters.isActive });
    }

    query.orderBy('risk.overallRiskScore', 'DESC');
    return query.getMany();
  }

  async findOne(id: string): Promise<SupplyChainRisk> {
    const record = await this.supplyChainRiskRepository.findOne({ where: { id } });
    if (!record) {
      throw new NotFoundException(`Supply Chain Risk with ID ${id} not found`);
    }
    return record;
  }

  /**
   * Every writer of `mitigationActions` goes through here: it reads the risk
   * under the same row lock as approveReorder and saves inside that
   * transaction, so no writer can save a stale copy of the array over a
   * reorder approval (and its requisition marker) committed meanwhile.
   */
  private withLockedRisk(
    id: string,
    fn: (risk: SupplyChainRisk) => void,
  ): Promise<SupplyChainRisk> {
    return this.supplyChainRiskRepository.manager.transaction(async (m) => {
      const risk = await m
        .getRepository(SupplyChainRisk)
        .findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!risk) throw new NotFoundException(`Supply Chain Risk with ID ${id} not found`);
      fn(risk);
      return m.getRepository(SupplyChainRisk).save(risk);
    });
  }

  async update(id: string, updateDto: Partial<SupplyChainRisk>): Promise<SupplyChainRisk> {
    return this.withLockedRisk(id, (record) => {
      const settled = (record.mitigationActions ?? []).filter((a) => a?.reorderItemId);
      Object.assign(record, updateDto);
      if (updateDto.mitigationActions) {
        // A reorder approval or dismissal is a record of what was done (and
        // of a requisition raised): an edit of the list cannot drop it.
        const kept = new Set(
          (record.mitigationActions ?? []).map((a) => a?.reorderItemId).filter(Boolean),
        );
        record.mitigationActions = [
          ...(record.mitigationActions ?? []),
          ...settled.filter((a) => !kept.has(a.reorderItemId)),
        ];
      }
      if (updateDto.probabilityScore || updateDto.impactScore) {
        record.overallRiskScore =
          (Number(record.probabilityScore) + Number(record.impactScore)) / 2;
        record.riskLevel = this.calculateRiskLevel(record.overallRiskScore);
      }
    });
  }

  async remove(id: string): Promise<void> {
    const record = await this.findOne(id);
    await this.supplyChainRiskRepository.remove(record);
  }

  async addMitigationAction(id: string, action: any): Promise<SupplyChainRisk> {
    return this.withLockedRisk(id, (record) => {
      const existing = action?.reorderItemId
        ? (record.mitigationActions ?? []).find((a) => a.reorderItemId === action.reorderItemId)
        : undefined;
      if (existing) {
        // The item's reorder suggestion is already settled; repeating the
        // same outcome is a no-op, a different one is refused.
        if (existing.effectiveness === action.effectiveness) return;
        throw new BadRequestException(
          existing.effectiveness === 'requisitioned'
            ? `The reorder was already raised as ${existing.requisitionNumber ?? 'a requisition'}`
            : 'The reorder suggestion was already dismissed',
        );
      }
      record.mitigationActions = [...(record.mitigationActions ?? []), action];
    });
  }

  async updateMitigationStatus(
    id: string,
    actionIndex: number,
    status: 'pending' | 'in_progress' | 'completed',
  ): Promise<SupplyChainRisk> {
    return this.withLockedRisk(id, (record) => {
      if (record.mitigationActions && record.mitigationActions[actionIndex]) {
        record.mitigationActions = record.mitigationActions.map((a, i) =>
          i === actionIndex ? { ...a, status } : a,
        );
      }
    });
  }

  async getRiskSummary(companyId: string): Promise<any> {
    const risks = await this.findAll({ companyId, isActive: true });

    const byLevel: Record<RiskLevel, number> = {
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
    };
    const byCategory: Record<string, number> = {};

    risks.forEach((r) => {
      byLevel[r.riskLevel]++;
      byCategory[r.category] = (byCategory[r.category] || 0) + 1;
    });

    const singleSourceRisks = risks.filter((r) => r.sourceType === 'single');
    const avgRiskScore =
      risks.length > 0
        ? risks.reduce((sum, r) => sum + Number(r.overallRiskScore), 0) / risks.length
        : 0;

    return {
      totalRisks: risks.length,
      byLevel,
      byCategory,
      singleSourceCount: singleSourceRisks.length,
      averageRiskScore: avgRiskScore,
      criticalItems: risks
        .filter((r) => r.riskLevel === 'critical')
        .map((r) => ({
          id: r.id,
          name: r.riskName,
          supplier: r.supplierName,
          score: r.overallRiskScore,
        })),
    };
  }

  async getBufferStockAlerts(companyId: string): Promise<any[]> {
    const risks = await this.findAll({ companyId, isActive: true });

    const alerts: any[] = [];
    risks.forEach((r) => {
      (r.affectedItems || []).forEach((item) => {
        if (item.stockStatus === 'critical' || item.stockStatus === 'low') {
          alerts.push({
            riskId: r.id,
            riskName: r.riskName,
            itemId: item.itemId,
            itemName: item.itemName,
            stockStatus: item.stockStatus,
            daysOfSupply: item.daysOfSupply,
            bufferStock: item.bufferStock,
          });
        }
      });
    });

    return alerts.sort((a, b) => a.daysOfSupply - b.daysOfSupply);
  }
}
