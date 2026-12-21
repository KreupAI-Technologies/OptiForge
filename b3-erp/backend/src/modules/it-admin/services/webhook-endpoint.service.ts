import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { WebhookEndpoint } from '../entities/webhook-endpoint.entity';
import { raisedEventTypes as ruleEventTypes } from '../../workflow/services/raised-events';
import { maskSecret, newWebhookSecret } from './webhook-signing';
import { webhookUrlProblem } from './webhook-sender';

/** An endpoint as the API shows it: the secret only as a hint. */
export type WebhookEndpointView = Omit<WebhookEndpoint, 'secret'> & {
  secret?: string;
  secretHint: string | null;
};

const STATUSES = new Set(['active', 'inactive']);

/** Events an endpoint can subscribe to: the ones business code raises, or '*'. */
export function webhookEventTypes(): Array<{ value: string; group: string }> {
  return [{ value: '*', group: 'all' }, ...ruleEventTypes()];
}

export function normaliseEvents(raw: unknown): string[] {
  const list = (Array.isArray(raw) ? raw : String(raw ?? '').split(','))
    .map((e) => String(e).trim())
    .filter(Boolean);
  if (!list.length) throw new BadRequestException('Choose at least one event');
  const known = new Set(webhookEventTypes().map((e) => e.value));
  const unknown = list.filter((e) => !known.has(e));
  if (unknown.length) throw new BadRequestException(`Unknown events: ${unknown.join(', ')}`);
  return Array.from(new Set(list));
}

function view(e: WebhookEndpoint, revealSecret = false): WebhookEndpointView {
  const { secret, ...rest } = e;
  return { ...rest, secretHint: maskSecret(secret), ...(revealSecret ? { secret } : {}) };
}

@Injectable()
export class WebhookEndpointService {
  constructor(
    @InjectRepository(WebhookEndpoint)
    private readonly repository: Repository<WebhookEndpoint>,
  ) {}

  async findAll(filters?: { companyId?: string; status?: string }): Promise<WebhookEndpointView[]> {
    const where: Record<string, any> = {};
    if (filters?.companyId) where.companyId = filters.companyId;
    if (filters?.status && filters.status !== 'all') where.status = filters.status;
    const rows = await this.repository.find({ where, order: { createdAt: 'DESC' } });
    return rows.map((r) => view(r));
  }

  async findOne(id: string): Promise<WebhookEndpointView> {
    return view(await this.load(id));
  }

  /** The secret is generated here and shown once, in this answer. */
  async create(data: Partial<WebhookEndpoint>): Promise<WebhookEndpointView> {
    const name = String(data.name ?? '').trim();
    if (!name) throw new BadRequestException('Name is required');
    const urlProblem = webhookUrlProblem(data.url);
    if (urlProblem) throw new BadRequestException(urlProblem);
    const status = data.status && STATUSES.has(data.status) ? data.status : 'active';
    const saved = await this.repository.save(
      this.repository.create({
        companyId: data.companyId,
        name,
        url: String(data.url).trim(),
        events: normaliseEvents(data.events),
        status,
        secret: newWebhookSecret(),
        successCount: 0,
        failureCount: 0,
      }),
    );
    return view(saved, true);
  }

  /** Name, URL, events and status can change; counters and the secret can't. */
  async update(id: string, data: Partial<WebhookEndpoint>): Promise<WebhookEndpointView> {
    const item = await this.load(id);
    if (data.name !== undefined) {
      const name = String(data.name).trim();
      if (!name) throw new BadRequestException('Name is required');
      item.name = name;
    }
    if (data.url !== undefined) {
      const urlProblem = webhookUrlProblem(data.url);
      if (urlProblem) throw new BadRequestException(urlProblem);
      item.url = String(data.url).trim();
    }
    if (data.events !== undefined) item.events = normaliseEvents(data.events);
    if (data.status !== undefined) {
      if (!STATUSES.has(data.status))
        throw new BadRequestException('Status must be active or inactive');
      item.status = data.status;
    }
    return view(await this.repository.save(item));
  }

  /** A new secret, shown once; the old one stops working immediately. */
  async rotateSecret(id: string): Promise<WebhookEndpointView> {
    const item = await this.load(id);
    item.secret = newWebhookSecret();
    return view(await this.repository.save(item), true);
  }

  async remove(id: string): Promise<void> {
    await this.repository.remove(await this.load(id));
  }

  private async load(id: string): Promise<WebhookEndpoint> {
    const item = await this.repository.findOne({ where: { id } });
    if (!item) throw new NotFoundException(`Webhook endpoint ${id} not found`);
    return item;
  }
}
