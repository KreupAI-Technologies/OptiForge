import Redis, { RedisOptions } from 'ioredis';

/** Where Redis is: a URL (redis:// or rediss:// for TLS), or host options. */
export interface RedisTarget {
  url?: string;
  options: RedisOptions;
}

/**
 * The Redis the app was told to use, or null when none is configured (the
 * public demo runs without one). REDIS_URL wins (docker-compose, Render Key
 * Value, Azure Cache and ElastiCache all hand out a URL); otherwise
 * BULL_REDIS_HOST with BULL_REDIS_PORT, BULL_REDIS_PASSWORD, BULL_REDIS_TLS.
 * Used by the job queues and the readiness check alike.
 */
export function redisTarget(env: NodeJS.ProcessEnv = process.env): RedisTarget | null {
  if (env.REDIS_URL?.trim()) {
    return { url: env.REDIS_URL.trim(), options: {} };
  }
  if (env.BULL_REDIS_HOST?.trim()) {
    return {
      options: {
        host: env.BULL_REDIS_HOST.trim(),
        port: Number(env.BULL_REDIS_PORT || 6379),
        password: env.BULL_REDIS_PASSWORD || undefined,
        tls: env.BULL_REDIS_TLS === 'true' ? {} : undefined,
      },
    };
  }
  return null;
}

/** A new client for the target, with extra options on top. */
export function redisClient(target: RedisTarget, extra: RedisOptions = {}): Redis {
  return target.url
    ? new Redis(target.url, { ...target.options, ...extra })
    : new Redis({ ...target.options, ...extra });
}

/** The configured Redis with options for a one-off readiness probe. */
export function configuredRedis(env: NodeJS.ProcessEnv = process.env): RedisTarget | null {
  const target = redisTarget(env);
  if (!target) return null;
  return {
    ...target,
    options: {
      ...target.options,
      lazyConnect: true,
      connectTimeout: 2000,
      maxRetriesPerRequest: 0,
      enableOfflineQueue: false,
      retryStrategy: () => null,
    },
  };
}

/** PING with a short timeout; returns the round trip in ms or throws. */
export async function pingRedis(target: RedisTarget): Promise<number> {
  const client = redisClient(target);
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
