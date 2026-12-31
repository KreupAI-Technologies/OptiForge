import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { RunOncePerSchedule } from '../../../common/jobs/run-once-per-schedule';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { PrismaService } from '../../prisma/prisma.service';
import { SupportAutomationEngineService } from './support-automation-engine.service';
import { SupportDeskService } from './support-desk.service';

/** The scheduled SLA check leaves out tickets that were due longer ago; "Run SLA checks" takes them all. */
export const SLA_CHECK_LOOKBACK_HOURS = 48;

/**
 * The clock of the support desk: every 5 minutes, company by company, it
 * flags missed targets, escalates by the SLA steps and runs the deadline and
 * time-based automation rules.
 */
@Injectable()
export class SupportAutomationClockService {
  private readonly logger = new Logger(SupportAutomationClockService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly desk: SupportDeskService,
    private readonly engine: SupportAutomationEngineService,
  ) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  @RunOncePerSchedule('support.automationClock')
  async tick(now = new Date()): Promise<void> {
    const companies = await this.prisma.supportTicket.groupBy({
      by: ['companyId'],
      where: { isActive: true },
    });
    for (const { companyId } of companies) {
      if (!companyId) continue;
      await TenantContext.run(
        { companyId, userId: 'system', username: 'automation', isSystemAdmin: false },
        async () => {
          try {
            await this.desk.runSlaChecks(now, {
              dueAfter: new Date(now.getTime() - SLA_CHECK_LOOKBACK_HOURS * 3_600_000),
            });
            await this.engine.runClockRules(now);
          } catch (e) {
            this.logger.error(`Support clock of ${companyId} failed: ${(e as Error)?.message}`);
          }
        },
      );
    }
  }
}
