import type { BullRootModuleOptions } from '@nestjs/bull';
import { redisClient, redisTarget } from './redis-config';

/**
 * Bull's Redis connections, from the same settings as the readiness check
 * (REDIS_URL, else BULL_REDIS_*). Without any, Bull points at
 * localhost:6379, nothing answers, and JobsService runs the jobs itself from
 * job_outbox. BULL_PREFIX separates several deployments on one Redis.
 */
export function bullRootOptions(env: NodeJS.ProcessEnv = process.env): BullRootModuleOptions {
  const target = redisTarget(env) ?? { options: { host: 'localhost', port: 6379 } };
  return {
    prefix: env.BULL_PREFIX || 'bull',
    createClient: (type) =>
      redisClient(
        target,
        type === 'client'
          ? // Commands fail at once while Redis is away instead of queueing in memory.
            { enableOfflineQueue: false, maxRetriesPerRequest: 1 }
          : // Blocking and subscriber connections, as Bull requires.
            { enableReadyCheck: false, maxRetriesPerRequest: null },
      ),
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
      removeOnComplete: 1000,
      // Failed jobs stay for inspection and retry (GET /admin/jobs), up to a limit.
      removeOnFail: 5000,
    },
  };
}
