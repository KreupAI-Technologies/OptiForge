import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PrismaService } from '../../prisma/prisma.service';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { User } from '../entities/user.entity';
import { NotificationRule } from '../entities/notification-rule.entity';
import { IntegrationStatusService } from './integration-status.service';
import { ConnectorStatus } from './integration-status';
import { DeliverySummary, summarise } from './notification-delivery';

const DAY = 24 * 60 * 60 * 1000;

/**
 * What the company's notifications really did over the last N days: what was
 * sent, how much was read, which channels can deliver, and the routing rules.
 */
@Injectable()
export class NotificationDeliveryService {
  constructor(
    private readonly prisma: PrismaService,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(NotificationRule) private readonly rules: Repository<NotificationRule>,
    private readonly integrations: IntegrationStatusService,
  ) {}

  async overview(days = 30): Promise<{
    since: string;
    days: number;
    summary: DeliverySummary;
    channels: ConnectorStatus[];
    rules: { total: number; active: number; firedInPeriod: number };
  }> {
    const companyId = TenantContext.companyId();
    if (!companyId) throw new ForbiddenException('Pick a company first: notifications belong to a company');
    const period = Math.min(Math.max(Math.floor(Number(days)) || 30, 1), 365);
    const since = new Date(Date.now() - period * DAY);

    const members = await this.users.find({ where: { companyId }, select: ['id'] });
    const ids = members.map((u) => u.id);
    const grouped = ids.length
      ? await this.prisma.notification.groupBy({
          by: ['type', 'priority', 'isRead'],
          where: { userId: { in: ids }, createdAt: { gte: since } },
          _count: { _all: true },
        })
      : [];

    const [status, ruleRows] = await Promise.all([
      this.integrations.status(),
      this.rules.find({ where: { companyId }, select: ['id', 'isActive', 'lastFiredAt'] }),
    ]);

    return {
      since: since.toISOString(),
      days: period,
      summary: summarise(
        grouped.map((g) => ({ type: g.type, priority: g.priority, isRead: g.isRead, count: g._count._all })),
      ),
      channels: status.connectors.filter((c) => c.key === 'email' || c.key === 'push' || c.key === 'sms'),
      rules: {
        total: ruleRows.length,
        active: ruleRows.filter((r) => r.isActive).length,
        firedInPeriod: ruleRows.filter((r) => r.lastFiredAt && new Date(r.lastFiredAt) >= since).length,
      },
    };
  }
}
