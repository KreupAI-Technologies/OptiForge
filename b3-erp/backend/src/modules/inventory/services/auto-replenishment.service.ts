import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { OnEvent } from '@nestjs/event-emitter';
import { Repository } from 'typeorm';
import { AutoReplenishmentConfig } from '../entities/replenishment.entity';
import {
  AutoReplenishmentRun,
  AutoReplenishmentRunLine,
  AutoReplenishmentTrigger,
} from '../entities/auto-replenishment-run.entity';
import { ReorderManagementService } from './reorder-management.service';
import {
  isDue,
  matchesConfig,
  nextRunAfter,
  shouldSubmit,
  successRate,
} from './auto-replenishment';
import { runAsCompany, TenantContext } from '../../../common/tenancy';
import { RunOncePerSchedule } from '../../../common/jobs/run-once-per-schedule';
import { WorkflowEventType } from '../../workflow/events/event-types';
import { PurchaseRequisitionService } from '../../procurement/services/purchase-requisition.service';

const errorText = (e: unknown) => (e as { message?: string })?.message ?? String(e);

/**
 * Runs the auto-replenishment configurations: each run takes the items at or
 * below their reorder point that fall under the configuration and raises a
 * draft replenishment requisition for each one not already on an open one
 * (submitted for approval when the configuration says so). Runs on its
 * schedule, on each low-stock event for real-time configurations, or on
 * demand, and every run is logged. The configurations used to be stored
 * without anything ever running them.
 */
@Injectable()
export class AutoReplenishmentService {
  private readonly logger = new Logger(AutoReplenishmentService.name);

  constructor(
    @InjectRepository(AutoReplenishmentConfig)
    private readonly configs: Repository<AutoReplenishmentConfig>,
    @InjectRepository(AutoReplenishmentRun)
    private readonly runs: Repository<AutoReplenishmentRun>,
    private readonly reorder: ReorderManagementService,
    private readonly moduleRef: ModuleRef,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  @RunOncePerSchedule('inventory.autoReplenishment')
  async sweep(): Promise<void> {
    const rows: Array<{ companyId: string }> = await this.configs
      .createQueryBuilder('c')
      .select('DISTINCT c.companyId', 'companyId')
      .where('c.enabled = true')
      .andWhere('c.companyId IS NOT NULL')
      .getRawMany();
    for (const { companyId } of rows) {
      try {
        await runAsCompany(companyId, 'auto-replenishment', () => this.runDue(new Date()));
      } catch (e) {
        this.logger.error(`Auto replenishment failed for company ${companyId}: ${errorText(e)}`);
      }
    }
  }

  /** The signed-in company's configurations that are due. */
  async runDue(now: Date): Promise<AutoReplenishmentRun[]> {
    const due = (await this.configs.find({ where: { enabled: true } })).filter((c) =>
      isDue(c, now),
    );
    const out: AutoReplenishmentRun[] = [];
    for (const config of due) out.push(await this.run(config, 'schedule', now));
    return out;
  }

  /** Real-time configurations react to an item falling to its reorder level. */
  @OnEvent(WorkflowEventType.STOCK_LOW, { async: true })
  async onStockLow(payload: { itemId?: string; tenantId?: string }): Promise<void> {
    const companyId = payload?.tenantId ?? TenantContext.current()?.companyId;
    if (!companyId || !payload?.itemId) return;
    try {
      await runAsCompany(companyId, 'auto-replenishment', async () => {
        const live = await this.configs.find({ where: { enabled: true, schedule: 'realtime' } });
        for (const config of live) await this.run(config, 'low-stock', new Date(), payload.itemId);
      });
    } catch (e) {
      this.logger.error(
        `Low-stock replenishment failed for item ${payload.itemId}: ${errorText(e)}`,
      );
    }
  }

  /** "Run now" from the screen. */
  async runNow(configId: string): Promise<AutoReplenishmentRun> {
    const config = await this.configs.findOne({ where: { id: configId } });
    if (!config)
      throw new NotFoundException(`Auto-replenishment configuration ${configId} not found`);
    return this.run(config, 'manual', new Date());
  }

  async history(configId?: string, limit = 50): Promise<AutoReplenishmentRun[]> {
    return this.runs.find({
      where: configId ? { configId } : {},
      order: { ranAt: 'DESC' },
      take: Math.min(Math.max(limit, 1), 200),
    });
  }

  private async run(
    config: AutoReplenishmentConfig,
    trigger: AutoReplenishmentTrigger,
    now: Date,
    onlyItemId?: string,
  ): Promise<AutoReplenishmentRun> {
    const suggestions = (await this.reorder.generateReorderSuggestions()).filter(
      (s) => (!onlyItemId || s.itemId === onlyItemId) && matchesConfig(config, s),
    );
    const lines: AutoReplenishmentRunLine[] = [];
    const requester = {
      id: 'system',
      username: `Auto replenishment: ${config.configName}`.slice(0, 100),
    };
    for (const s of suggestions) {
      const base = { itemId: s.itemId, itemCode: s.itemCode, itemName: s.itemName, uom: s.uom };
      try {
        const pr = await this.reorder.raiseRequisition(s.itemId, { requester });
        if (!pr.created) {
          lines.push({
            ...base,
            quantity: pr.quantity,
            totalCost: pr.totalCost,
            action: 'skipped',
            prId: pr.prId,
            prNumber: pr.prNumber,
            reason: `Already on ${pr.prNumber}`,
          });
          continue;
        }
        let action: AutoReplenishmentRunLine['action'] = 'raised';
        let reason = s.reason;
        if (shouldSubmit(config, pr.totalCost)) {
          try {
            await this.requisitions().submit(pr.prId);
            action = 'submitted';
          } catch (e) {
            reason = `${reason}; left as draft: ${errorText(e)}`;
          }
        } else if (config.autoApprove) {
          reason = `${reason}; left as draft: value above ${Number(config.maxOrderValue)}`;
        }
        lines.push({
          ...base,
          quantity: pr.quantity,
          totalCost: pr.totalCost,
          action,
          prId: pr.prId,
          prNumber: pr.prNumber,
          reason,
        });
      } catch (e) {
        lines.push({
          ...base,
          quantity: s.suggestedQuantity,
          totalCost: s.totalCost,
          action: 'failed',
          reason: errorText(e),
        });
      }
    }
    const counts = {
      raised: lines.filter((l) => l.action === 'raised' || l.action === 'submitted').length,
      submitted: lines.filter((l) => l.action === 'submitted').length,
      skipped: lines.filter((l) => l.action === 'skipped').length,
      failed: lines.filter((l) => l.action === 'failed').length,
    };
    const companyId = config.companyId ?? TenantContext.current()?.companyId ?? '';
    const saved = await this.runs.save(
      this.runs.create({
        companyId,
        configId: config.id,
        configName: config.configName,
        trigger,
        ranAt: now,
        lines,
        ...counts,
      }),
    );
    // Event runs for one item don't move the schedule.
    const patch: Partial<AutoReplenishmentConfig> = {
      lastRun: now,
      totalRequests: (Number(config.totalRequests) || 0) + counts.raised,
      successRate: successRate(counts),
    };
    if (trigger !== 'low-stock') patch.nextRun = nextRunAfter(config.schedule, now);
    await this.configs.update({ id: config.id }, patch);
    return saved;
  }

  private requisitions(): PurchaseRequisitionService {
    return this.moduleRef.get(PurchaseRequisitionService, { strict: false });
  }
}
