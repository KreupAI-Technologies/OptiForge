import Redis, { RedisOptions } from 'ioredis';

/**
 * The Redis the app was told to use, or null when none is configured (the
 * public demo runs without one). REDIS_URL wins; otherwise BULL_REDIS_HOST.
 */
export function configuredRedis(
  env: NodeJS.ProcessEnv = process.env,
): { url?: string; options: RedisOptions } | null {
  const common: RedisOptions = {
    lazyConnect: true,
    connectTimeout: 2000,
    maxRetriesPerRequest: 0,
    enableOfflineQueue: false,
    retryStrategy: () => null,
  };
  if (env.REDIS_URL?.trim()) {
    return { url: env.REDIS_URL.trim(), options: common };
  }
  if (env.BULL_REDIS_HOST?.trim()) {
    return {
      options: {
        ...common,
        host: env.BULL_REDIS_HOST.trim(),
        port: Number(env.BULL_REDIS_PORT || 6379),
        password: env.BULL_REDIS_PASSWORD || undefined,
        tls: env.BULL_REDIS_TLS === 'true' ? {} : undefined,
      },
    };
  }
  return null;
}

/** PING with a short timeout; returns the round trip in ms or throws. */
export async function pingRedis(target: { url?: string; options: RedisOptions }): Promise<number> {
  const client = target.url ? new Redis(target.url, target.options) : new Redis(target.options);
  client.on('error', () => undefined);
  const started = Date.now();
  try {
    await client.connect();
    await Promise.race([
      client.ping(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('PING timed out')), 2000)),
    ]);
    return Date.now() - started;
  } finally {
    client.disconnect();
  }
}
