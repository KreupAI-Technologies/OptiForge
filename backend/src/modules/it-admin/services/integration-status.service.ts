import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThanOrEqual, Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { isProductionDeployment } from '../../../common/config/secrets-check';
import { EmailLog } from '../entities/email-log.entity';
import { WebhookEndpoint } from '../entities/webhook-endpoint.entity';
import { WebhookDelivery, WebhookDeliveryStatus } from '../entities/webhook-delivery.entity';
import { SsoConnection } from '../../auth/sso/sso-connection.entity';
import { MESIntegration } from '../../production/entities/mes-integration.entity';
import { PushSubscriptionEntity } from '../../notifications/entities/push-subscription.entity';
import { EmailSettingsService } from './email-settings.service';
import {
  ConnectorStatus,
  emailConnector,
  mesConnector,
  pushConnector,
  smsConnector,
  ssoConnector,
  storageConnector,
  webhookConnector,
} from './integration-status';

const DAY = 24 * 60 * 60 * 1000;

/** Live status of every integration the system has, for the signed-in company. */
@Injectable()
export class IntegrationStatusService {
  constructor(
    private readonly emailSettings: EmailSettingsService,
    @InjectRepository(EmailLog) private readonly emailLog: Repository<EmailLog>,
    @InjectRepository(WebhookEndpoint) private readonly endpoints: Repository<WebhookEndpoint>,
    @InjectRepository(WebhookDelivery) private readonly deliveries: Repository<WebhookDelivery>,
    @InjectRepository(SsoConnection) private readonly sso: Repository<SsoConnection>,
    @InjectRepository(MESIntegration) private readonly mes: Repository<MESIntegration>,
    @InjectRepository(PushSubscriptionEntity)
    private readonly push: Repository<PushSubscriptionEntity>,
  ) {}

  private companyId(): string {
    const id = TenantContext.companyId();
    if (!id) throw new ForbiddenException('Pick a company first: integrations belong to a company');
    return id;
  }

  async status(): Promise<{ generatedAt: string; connectors: ConnectorStatus[] }> {
    const companyId = this.companyId();
    const [email, sso, webhooks, mes, pushCount] = await Promise.all([
      this.email(companyId),
      this.ssoStatus(companyId),
      this.webhooks(companyId),
      this.mesStatus(companyId),
      this.push.count({ where: { companyId } }),
    ]);
    const env = process.env;
    return {
      generatedAt: new Date().toISOString(),
      connectors: [
        email,
        sso,
        webhooks,
        mes,
        storageConnector(env, isProductionDeployment(env)),
        smsConnector(env),
        pushConnector(env, pushCount),
      ],
    };
  }

  private async email(companyId: string): Promise<ConnectorStatus> {
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    const [view, stats, lastSent, lastFailed] = await Promise.all([
      this.emailSettings.getSettings(),
      this.emailSettings.stats(),
      this.emailLog.findOne({
        where: { companyId, status: 'sent' as const },
        order: { createdAt: 'DESC' },
      }),
      this.emailLog.findOne({
        where: {
          companyId,
          status: 'failed' as const,
          createdAt: MoreThanOrEqual(new Date(Date.now() - 30 * DAY)),
        },
        order: { createdAt: 'DESC' },
      }),
    ]);
    return emailConnector({
      sendingEnabled: view.sendingEnabled,
      useOwnServer: view.useOwnServer,
      host: view.host,
      fromEmail: view.fromEmail,
      platformConfigured: view.platform.configured,
      platformFrom: view.platform.from,
      sentThisMonth: stats.sentThisMonth,
      failedThisMonth: stats.failed,
      lastSentAt: lastSent?.createdAt ?? null,
      lastFailure: lastFailed ? { at: lastFailed.createdAt, error: lastFailed.error } : null,
    });
  }

  private async ssoStatus(companyId: string): Promise<ConnectorStatus> {
    const row = await this.sso.findOne({ where: { companyId } });
    return ssoConnector({
      exists: !!row,
      enabled: row?.enabled ?? false,
      provider: row?.provider ?? null,
      issuer: row?.issuer ?? null,
      domains: row?.allowedDomains ?? [],
      requireSso: row?.requireSso ?? false,
      lastLoginAt: row?.lastLoginAt ?? null,
    });
  }

  private async webhooks(companyId: string): Promise<ConnectorStatus> {
    const since = new Date(Date.now() - 7 * DAY);
    const [endpoints, counts, lastDelivered, lastFailed] = await Promise.all([
      this.endpoints.find({ where: { companyId }, select: ['id', 'name', 'status'] }),
      this.deliveries
        .createQueryBuilder('d')
        .select('d.status', 'status')
        .addSelect('COUNT(*) FILTER (WHERE d.updatedAt >= :since)', 'recent')
        .addSelect('COUNT(*)', 'total')
        .where('d.companyId = :companyId', { companyId })
        .setParameter('since', since)
        .groupBy('d.status')
        .getRawMany<{ status: string; recent: string; total: string }>(),
      this.deliveries.findOne({
        where: { companyId, status: WebhookDeliveryStatus.DELIVERED },
        order: { deliveredAt: 'DESC' },
      }),
      this.deliveries.findOne({
        where: {
          companyId,
          status: WebhookDeliveryStatus.FAILED,
          updatedAt: MoreThanOrEqual(new Date(Date.now() - 30 * DAY)),
        },
        order: { updatedAt: 'DESC' },
      }),
    ]);
    const by = (s: string) => counts.find((c) => c.status === s);
    const failedEndpoint = lastFailed
      ? endpoints.find((e) => e.id === lastFailed.endpointId)
      : undefined;
    return webhookConnector({
      endpoints: endpoints.length,
      activeEndpoints: endpoints.filter((e) => e.status === 'active').length,
      delivered7d: Number(by(WebhookDeliveryStatus.DELIVERED)?.recent ?? 0),
      failed7d: Number(by(WebhookDeliveryStatus.FAILED)?.recent ?? 0),
      pending: Number(by(WebhookDeliveryStatus.PENDING)?.total ?? 0),
      lastDeliveredAt: lastDelivered?.deliveredAt ?? null,
      lastFailure: lastFailed
        ? {
            at: lastFailed.updatedAt,
            endpoint: failedEndpoint?.name ?? 'an endpoint',
            error: lastFailed.lastError,
          }
        : null,
    });
  }

  private async mesStatus(companyId: string): Promise<ConnectorStatus> {
    const rows = await this.mes.find({
      where: { companyId },
      select: ['id', 'integrationName', 'status', 'isActive', 'lastSyncAt', 'lastSyncStatus'],
    });
    return mesConnector(
      rows.map((r) => ({
        name: r.integrationName,
        status: r.status,
        isActive: r.isActive,
        lastSyncAt: r.lastSyncAt,
        lastSyncStatus: r.lastSyncStatus,
      })),
    );
  }
}
