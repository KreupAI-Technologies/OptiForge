import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { runAsCompany, TenantContext } from '../../../common/tenancy/tenant-context';
import { WebhookEndpoint } from '../entities/webhook-endpoint.entity';
import { WebhookDelivery, WebhookDeliveryStatus } from '../entities/webhook-delivery.entity';
import { postWebhook, WebhookResponse } from './webhook-sender';
import { signWebhook, WEBHOOK_HEADERS } from './webhook-signing';

/** Attempts before a delivery is given up as failed. */
export const WEBHOOK_MAX_ATTEMPTS = 6;
/** A claimed delivery becomes due again after this if the worker dies mid-send. */
const LEASE_MS = 5 * 60_000;

/** Wait before the next attempt: 1, 5, 25 minutes, ~2 h, ~10 h (at most 12 h). */
export const webhookRetryDelayMs = (attempts: number) =>
  Math.min(60_000 * 5 ** Math.max(0, attempts - 1), 12 * 3_600_000);

/** True when an endpoint subscribed to this event. */
export function subscribes(
  endpoint: Pick<WebhookEndpoint, 'events' | 'status'>,
  type: string,
): boolean {
  if (endpoint.status !== 'active') return false;
  const events = (endpoint.events ?? []).map((e) => String(e).trim());
  return events.includes(type) || events.includes('*');
}

/** The JSON body an endpoint receives. */
export function webhookBody(
  delivery: Pick<WebhookDelivery, 'id' | 'eventType' | 'payload' | 'createdAt'>,
): string {
  return JSON.stringify({
    id: delivery.id,
    type: delivery.eventType,
    createdAt: new Date(delivery.createdAt ?? Date.now()).toISOString(),
    data: delivery.payload ?? {},
  });
}

/**
 * Calls the company's webhook endpoints when business events happen.
 *
 * Every company-tagged 'workflow.event' (the same envelope notification
 * rules use) is written as one it_webhook_deliveries row per subscribed
 * endpoint, then posted, signed with the endpoint's secret
 * (X-OptiForge-Signature: t=..,v1=HMAC-SHA256). Rows are claimed with
 * FOR UPDATE SKIP LOCKED and leased, so several API instances can run this
 * side by side. Non-2xx answers and network errors are retried with backoff
 * up to WEBHOOK_MAX_ATTEMPTS, then marked failed (an admin can retry).
 * Runs after each event and every WEBHOOK_POLL_MS (default 15 s; 0 = off).
 */
@Injectable()
export class WebhookDeliveryService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(WebhookDeliveryService.name);
  private timer?: NodeJS.Timeout;
  private running: Promise<number> | null = null;
  private again = false;

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(WebhookEndpoint)
    private readonly endpoints: Repository<WebhookEndpoint>,
    @InjectRepository(WebhookDelivery)
    private readonly deliveries: Repository<WebhookDelivery>,
  ) {}

  onApplicationBootstrap() {
    const every = Number(process.env.WEBHOOK_POLL_MS ?? 15_000);
    if (every > 0) {
      this.timer = setInterval(() => this.kick(), every);
      this.timer.unref();
    }
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  @OnEvent('workflow.event', { async: true })
  async onWorkflowEvent(event: {
    type?: string;
    payload?: unknown;
    companyId?: string | null;
  }): Promise<void> {
    const companyId = event?.companyId;
    const type = event?.type;
    if (!companyId || !type) return;
    try {
      const queued = await runAsCompany(companyId, 'webhooks', () =>
        this.enqueue(companyId, type, event.payload),
      );
      if (queued) this.kick();
    } catch (err) {
      // A webhook problem must never break the business action that raised the event.
      this.logger.error(`Queueing webhooks for ${type} failed: ${(err as Error).message}`);
    }
  }

  /** Writes one delivery per subscribed endpoint; returns how many. */
  async enqueue(companyId: string, type: string, payload: unknown): Promise<number> {
    const hits = (await this.endpoints.find({ where: { companyId, status: 'active' } })).filter(
      (e) => subscribes(e, type),
    );
    if (!hits.length) return 0;
    const data = jsonSafe(payload);
    await this.deliveries.save(
      hits.map((e) =>
        this.deliveries.create({ companyId, endpointId: e.id, eventType: type, payload: data }),
      ),
    );
    return hits.length;
  }

  /** Process what is due, without overlapping runs in this process. */
  kick(): void {
    if (this.running) {
      this.again = true;
      return;
    }
    this.running = this.processDue()
      .catch((err) => {
        this.logger.error(`Webhook run failed: ${err?.message ?? err}`);
        return 0;
      })
      .finally(() => {
        this.running = null;
        if (this.again) {
          this.again = false;
          this.kick();
        }
      });
  }

  async processDue(limit = 50): Promise<number> {
    let handled = 0;
    while (handled < limit && (await this.processOne())) handled++;
    return handled;
  }

  /** Claims one due delivery, sends it and records the outcome. False when none is due. */
  async processOne(): Promise<boolean> {
    const result = await this.dataSource.query(
      `UPDATE "it_webhook_deliveries"
          SET "attempts" = "attempts" + 1,
              "nextAttemptAt" = now() + ($2 || ' milliseconds')::interval,
              "updatedAt" = now()
        WHERE "id" = (
          SELECT "id" FROM "it_webhook_deliveries"
           WHERE "status" = $1 AND "nextAttemptAt" <= now()
           ORDER BY "createdAt", "id"
           LIMIT 1
           FOR UPDATE SKIP LOCKED)
        RETURNING *`,
      [WebhookDeliveryStatus.PENDING, String(LEASE_MS)],
    );
    const rows: WebhookDelivery[] = Array.isArray(result?.[0]) ? result[0] : result;
    const row = rows?.[0];
    if (!row) return false;
    await runAsCompany(row.companyId, 'webhooks', () => this.send(row));
    return true;
  }

  private async send(row: WebhookDelivery): Promise<WebhookResponse> {
    const endpoint = await this.endpoints.findOne({ where: { id: row.endpointId } });
    const res: WebhookResponse =
      !endpoint || endpoint.status !== 'active'
        ? { status: null, error: 'The endpoint is no longer active', durationMs: 0 }
        : await this.post(endpoint, row);
    const ok = res.error === null;
    const giveUp =
      !ok && (!endpoint || endpoint.status !== 'active' || row.attempts >= WEBHOOK_MAX_ATTEMPTS);
    await this.deliveries.update(row.id, {
      status: ok
        ? WebhookDeliveryStatus.DELIVERED
        : giveUp
          ? WebhookDeliveryStatus.FAILED
          : WebhookDeliveryStatus.PENDING,
      responseStatus: res.status,
      lastError: res.error ? res.error.slice(0, 2000) : null,
      deliveredAt: ok ? new Date() : null,
      ...(ok || giveUp
        ? {}
        : { nextAttemptAt: new Date(Date.now() + webhookRetryDelayMs(row.attempts)) }),
    });
    if (endpoint) {
      await this.endpoints.increment({ id: endpoint.id }, ok ? 'successCount' : 'failureCount', 1);
      await this.endpoints.update(endpoint.id, { lastTriggered: new Date().toISOString() });
    }
    if (!ok) {
      this.logger.warn(
        `Webhook ${row.eventType} to endpoint ${row.endpointId} ${giveUp ? 'failed' : 'will be retried'}: ${res.error}`,
      );
    }
    return res;
  }

  private post(endpoint: WebhookEndpoint, row: WebhookDelivery): Promise<WebhookResponse> {
    const body = webhookBody(row);
    return postWebhook(endpoint.url, body, {
      [WEBHOOK_HEADERS.event]: row.eventType,
      [WEBHOOK_HEADERS.delivery]: row.id,
      [WEBHOOK_HEADERS.signature]: signWebhook(endpoint.secret ?? '', body),
    });
  }

  /** Sends a `webhook.test` event now and returns what the endpoint answered. */
  async test(endpointId: string): Promise<WebhookDelivery> {
    const endpoint = await this.endpoints.findOne({ where: { id: endpointId } });
    if (!endpoint) throw new NotFoundException(`Webhook endpoint ${endpointId} not found`);
    const ctx = TenantContext.current();
    const companyId = endpoint.companyId ?? ctx?.companyId;
    if (!companyId) throw new BadRequestException('Pick a company before testing a webhook');
    const row = await this.deliveries.save(
      this.deliveries.create({
        companyId,
        endpointId: endpoint.id,
        eventType: 'webhook.test',
        payload: { message: 'Test delivery from OptiForge', sentBy: ctx?.username ?? null },
        attempts: 1,
        // A test is sent once, here; the worker never picks it up.
        status: WebhookDeliveryStatus.FAILED,
      }),
    );
    const res = await this.post(endpoint, row);
    const ok = res.error === null;
    await this.deliveries.update(row.id, {
      status: ok ? WebhookDeliveryStatus.DELIVERED : WebhookDeliveryStatus.FAILED,
      responseStatus: res.status,
      lastError: res.error,
      deliveredAt: ok ? new Date() : null,
    });
    return this.deliveries.findOneOrFail({ where: { id: row.id } });
  }

  async list(endpointId: string, limit = 50): Promise<WebhookDelivery[]> {
    return this.deliveries.find({
      where: { endpointId },
      order: { createdAt: 'DESC' },
      take: Math.min(Math.max(1, limit), 200),
    });
  }

  /** Queues a failed delivery for one more attempt now. */
  async retry(deliveryId: string): Promise<WebhookDelivery> {
    const row = await this.deliveries.findOne({ where: { id: deliveryId } });
    if (!row) throw new NotFoundException(`Delivery ${deliveryId} not found`);
    if (row.status !== WebhookDeliveryStatus.FAILED || row.eventType === 'webhook.test') {
      throw new BadRequestException('Only a failed event delivery can be retried');
    }
    await this.deliveries.update(row.id, {
      status: WebhookDeliveryStatus.PENDING,
      nextAttemptAt: new Date(),
      attempts: Math.min(row.attempts, WEBHOOK_MAX_ATTEMPTS - 1),
    });
    this.kick();
    return this.deliveries.findOneOrFail({ where: { id: row.id } });
  }
}

function jsonSafe(value: unknown): Record<string, unknown> {
  try {
    const parsed = JSON.parse(JSON.stringify(value ?? {}));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed
      : { value: parsed };
  } catch {
    return {};
  }
}
