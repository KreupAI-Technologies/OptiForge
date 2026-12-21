import * as http from 'http';
import * as https from 'https';
import { LookupFunction } from 'net';
import { resolveOutboundHost } from '../../../common/net/outbound-host';

export interface WebhookResponse {
  status: number | null;
  error: string | null;
  durationMs: number;
}

/** http:// endpoints are accepted only where private hosts are (on-prem). */
export function webhookUrlProblem(raw: string | null | undefined): string | null {
  let url: URL;
  try {
    url = new URL(String(raw ?? '').trim());
  } catch {
    return 'The endpoint URL is not a valid URL';
  }
  const onPrem = (process.env.OUTBOUND_ALLOW_PRIVATE_HOSTS ?? '').toLowerCase() === 'true';
  if (url.protocol !== 'https:' && !(onPrem && url.protocol === 'http:')) {
    return 'The endpoint URL must start with https://';
  }
  if (url.username || url.password) return 'Put credentials in the signing secret, not the URL';
  return null;
}

/**
 * POSTs a JSON body. The host is resolved and checked against private and
 * metadata ranges (common/net/outbound-host) inside the socket's own lookup,
 * so the address checked is the address connected to. Redirects are not
 * followed; anything but 2xx counts as a failure.
 */
export async function postWebhook(
  rawUrl: string,
  body: string,
  headers: Record<string, string>,
  timeoutMs = Number(process.env.WEBHOOK_TIMEOUT_MS ?? 10_000),
): Promise<WebhookResponse> {
  const started = Date.now();
  const done = (status: number | null, error: string | null): WebhookResponse => ({
    status,
    error,
    durationMs: Date.now() - started,
  });
  const problem = webhookUrlProblem(rawUrl);
  if (problem) return done(null, problem);
  const url = new URL(rawUrl);
  // An IP literal never goes through `lookup`, so check the host up front too.
  try {
    await resolveOutboundHost(url.hostname.replace(/^\[|\]$/g, ''));
  } catch (err) {
    return done(null, (err as Error).message);
  }
  const lookup: LookupFunction = (hostname, options, callback) => {
    resolveOutboundHost(hostname).then(
      (address) => {
        const family = address.includes(':') ? 6 : 4;
        if ((options as { all?: boolean })?.all) {
          (callback as any)(null, [{ address, family }]);
        } else {
          callback(null, address, family);
        }
      },
      (err) => callback(err as NodeJS.ErrnoException, '', 4),
    );
  };
  const client = url.protocol === 'http:' ? http : https;
  return new Promise<WebhookResponse>((resolve) => {
    const req = client.request(
      url,
      {
        method: 'POST',
        lookup,
        timeout: timeoutMs,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
          'User-Agent': 'OptiForge-Webhooks/1.0',
          ...headers,
        },
      },
      (res) => {
        res.resume(); // the body is not needed
        const status = res.statusCode ?? 0;
        resolve(
          done(status, status >= 200 && status < 300 ? null : `Endpoint answered HTTP ${status}`),
        );
      },
    );
    req.on('timeout', () => req.destroy(new Error(`No answer within ${timeoutMs} ms`)));
    req.on('error', (err) => resolve(done(null, err.message)));
    req.end(body);
  });
}
