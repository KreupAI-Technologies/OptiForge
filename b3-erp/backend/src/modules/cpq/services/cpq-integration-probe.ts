import { lookup } from 'dns/promises';
import { isIP } from 'net';

/**
 * Connection test for a CPQ integration endpoint: one HTTP request to the
 * configured API URL, made only to public addresses unless the deployment
 * opts in (on-prem installs that integrate with a LAN ERP or PLM set
 * CPQ_INTEGRATION_ALLOW_PRIVATE=true).
 */
export interface ProbeResult {
  success: boolean;
  message: string;
  httpStatus?: number;
  durationMs: number;
}

function privateV4(ip: string): boolean {
  const [a, b] = ip.split('.').map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

export function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 4) return privateV4(ip);
  const v6 = ip.toLowerCase();
  const mapped = v6.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return privateV4(mapped[1]);
  return (
    v6 === '::' ||
    v6 === '::1' ||
    v6.startsWith('fc') ||
    v6.startsWith('fd') ||
    v6.startsWith('fe8') ||
    v6.startsWith('fe9') ||
    v6.startsWith('fea') ||
    v6.startsWith('feb') ||
    v6.startsWith('ff')
  );
}

export async function probeEndpoint(
  rawUrl: string | undefined,
  apiKey?: string,
  timeoutMs = 8000,
): Promise<ProbeResult> {
  const started = Date.now();
  const done = (success: boolean, message: string, httpStatus?: number): ProbeResult => ({
    success,
    message,
    httpStatus,
    durationMs: Date.now() - started,
  });
  if (!rawUrl) return done(false, 'No API URL is configured');
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return done(false, `"${rawUrl}" is not a valid URL`);
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return done(false, 'Only http and https endpoints can be tested');
  }
  if (process.env.CPQ_INTEGRATION_ALLOW_PRIVATE !== 'true') {
    const host = url.hostname.replace(/^\[|\]$/g, '');
    let addresses: string[];
    try {
      addresses = isIP(host) ? [host] : (await lookup(host, { all: true })).map((a) => a.address);
    } catch {
      return done(false, `Host ${url.hostname} could not be resolved`);
    }
    if (addresses.some(isPrivateAddress)) {
      return done(
        false,
        `${url.hostname} resolves to a private address; private endpoints are not tested from this server`,
      );
    }
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'manual',
      signal: controller.signal,
      headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : undefined,
    });
    if (res.status < 400) return done(true, `Reachable (HTTP ${res.status})`, res.status);
    if (res.status === 401 || res.status === 403) {
      return done(
        false,
        `Reachable, but the credentials were refused (HTTP ${res.status})`,
        res.status,
      );
    }
    return done(false, `Endpoint answered HTTP ${res.status}`, res.status);
  } catch (err) {
    return done(
      false,
      controller.signal.aborted
        ? `No answer within ${timeoutMs / 1000}s`
        : `Connection failed: ${(err as Error).message}`,
    );
  } finally {
    clearTimeout(timer);
  }
}
