import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as webpush from 'web-push';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { PushSubscriptionEntity } from '../entities/push-subscription.entity';

export interface PushPayload {
  title: string;
  body: string;
  /** Page the notification opens (same origin). */
  url?: string;
}

interface VapidKeys {
  publicKey: string;
  privateKey: string;
  subject: string;
}

/** Push services of the major browsers; the server only ever posts to these. */
const PUSH_SERVICE_HOSTS = [
  'fcm.googleapis.com',
  'android.googleapis.com',
  'updates.push.services.mozilla.com',
  'push.services.mozilla.com',
  'notify.windows.com',
  'push.apple.com',
];

/** Subscriptions that failed this many times in a row are dropped. */
export const MAX_PUSH_FAILURES = 10;

export function readVapidKeys(env: NodeJS.ProcessEnv = process.env): VapidKeys | null {
  const publicKey = env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = env.VAPID_PRIVATE_KEY?.trim();
  const subject = env.VAPID_SUBJECT?.trim();
  if (!publicKey || !privateKey || !subject) return null;
  return { publicKey, privateKey, subject };
}

/** True when the browser-supplied endpoint is an https URL of a known push service (or PUSH_ALLOWED_HOSTS). */
export function isAllowedPushEndpoint(
  endpoint: string,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return false;
  const extra = (env.PUSH_ALLOWED_HOSTS ?? '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  const host = url.hostname.toLowerCase();
  return [...PUSH_SERVICE_HOSTS, ...extra].some((h) => host === h || host.endsWith(`.${h}`));
}

/**
 * Browser push (Web Push with VAPID). Configure VAPID_PUBLIC_KEY,
 * VAPID_PRIVATE_KEY and VAPID_SUBJECT (mailto: or https: contact); generate
 * the pair once with `npx web-push generate-vapid-keys`. Without them push is
 * off and nothing is stored or sent.
 */
@Injectable()
export class WebPushService {
  private readonly logger = new Logger(WebPushService.name);
  private readonly keys = readVapidKeys();

  constructor(
    @InjectRepository(PushSubscriptionEntity)
    private readonly subscriptions: Repository<PushSubscriptionEntity>,
  ) {
    const partial = ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'].filter(
      (k) => process.env[k],
    );
    if (!this.keys && partial.length) {
      this.logger.error(
        `Push is off: set all of VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT (only ${partial.join(', ')} set)`,
      );
    }
  }

  isConfigured(): boolean {
    return this.keys !== null;
  }

  publicKey(): string | null {
    return this.keys?.publicKey ?? null;
  }

  /** Saves the browser's subscription for this user (a re-used browser moves to the new user). */
  async subscribe(
    userId: string,
    sub: { endpoint: string; p256dh: string; auth: string },
    userAgent?: string,
  ) {
    if (!this.keys)
      throw new ServiceUnavailableException('Push notifications are not set up on this server');
    if (!isAllowedPushEndpoint(sub.endpoint))
      throw new BadRequestException('Unsupported push service');
    await this.subscriptions
      .createQueryBuilder()
      .insert()
      .into(PushSubscriptionEntity)
      .values({
        companyId: TenantContext.current()?.companyId ?? null,
        userId,
        endpoint: sub.endpoint,
        p256dh: sub.p256dh,
        auth: sub.auth,
        userAgent: userAgent?.slice(0, 255) ?? null,
        failureCount: 0,
      })
      .orUpdate(
        ['userId', 'companyId', 'p256dh', 'auth', 'userAgent', 'failureCount'],
        ['endpoint'],
      )
      .execute();
    return { subscribed: true };
  }

  async unsubscribe(userId: string, endpoint: string) {
    await this.subscriptions.delete({ userId, endpoint });
    return { subscribed: false };
  }

  async countFor(userId: string): Promise<number> {
    return this.subscriptions.count({ where: { userId } });
  }

  /** Sends to every browser the user subscribed; drops subscriptions the push service says are gone. */
  async sendToUser(
    userId: string,
    payload: PushPayload,
  ): Promise<{ sent: number; failed: number; removed: number }> {
    const result = { sent: 0, failed: 0, removed: 0 };
    if (!this.keys) return result;
    const subs = await this.subscriptions.find({ where: { userId } });
    const body = JSON.stringify({ title: payload.title, body: payload.body, url: payload.url });
    for (const s of subs) {
      if (!isAllowedPushEndpoint(s.endpoint)) {
        await this.subscriptions.delete({ id: s.id });
        result.removed++;
        continue;
      }
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          body,
          {
            vapidDetails: this.keys,
            TTL: 24 * 3600,
            timeout: 10_000,
          },
        );
        await this.subscriptions.update(
          { id: s.id },
          { lastSuccessAt: new Date(), failureCount: 0 },
        );
        result.sent++;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410 || s.failureCount + 1 >= MAX_PUSH_FAILURES) {
          await this.subscriptions.delete({ id: s.id });
          result.removed++;
        } else {
          await this.subscriptions.update({ id: s.id }, { failureCount: s.failureCount + 1 });
          result.failed++;
          this.logger.warn(
            `Push to a subscription of user ${userId} failed (${status ?? (e as Error).message})`,
          );
        }
      }
    }
    return result;
  }
}
