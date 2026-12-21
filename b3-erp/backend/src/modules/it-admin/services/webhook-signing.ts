import { createHmac, randomBytes, timingSafeEqual } from 'crypto';

/** Header names sent with every webhook call. */
export const WEBHOOK_HEADERS = {
  event: 'X-OptiForge-Event',
  delivery: 'X-OptiForge-Delivery',
  signature: 'X-OptiForge-Signature',
} as const;

export function newWebhookSecret(): string {
  return `whsec_${randomBytes(24).toString('hex')}`;
}

/** What the screen shows of a stored secret. */
export function maskSecret(secret: string | null | undefined): string | null {
  if (!secret) return null;
  return `${secret.slice(0, 6)}…${secret.slice(-4)}`;
}

/**
 * `t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<body>" with the secret>`,
 * the scheme receivers commonly verify (timestamp guards against replays).
 */
export function signWebhook(secret: string, body: string, at = new Date()): string {
  const t = Math.floor(at.getTime() / 1000);
  const v1 = createHmac('sha256', secret).update(`${t}.${body}`).digest('hex');
  return `t=${t},v1=${v1}`;
}

/** Receiver-side check, exported for docs/tests. */
export function verifyWebhookSignature(
  secret: string,
  body: string,
  header: string,
  toleranceSeconds = 300,
  now = new Date(),
): boolean {
  const parts = Object.fromEntries(header.split(',').map((p) => p.split('=') as [string, string]));
  const t = Number(parts.t);
  if (!Number.isFinite(t) || Math.abs(now.getTime() / 1000 - t) > toleranceSeconds) return false;
  const expected = createHmac('sha256', secret).update(`${t}.${body}`).digest('hex');
  const given = String(parts.v1 ?? '');
  return (
    given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected))
  );
}
