import type { Job } from 'bull';
import { TenantContext, TenantContextValue } from '../tenancy/tenant-context';

/** Key in job data that carries the company and user that queued the job. */
export const JOB_TENANT_KEY = '__tenant';

/** The context to queue with: who is asking, for which company. */
export function jobTenant(): TenantContextValue | undefined {
  const ctx = TenantContext.current();
  return ctx
    ? {
        companyId: ctx.companyId ?? null,
        userId: ctx.userId,
        username: ctx.username,
        employeeId: ctx.employeeId ?? null,
        isSystemAdmin: !!ctx.isSystemAdmin,
      }
    : undefined;
}

/**
 * Runs a Bull handler in the company the job was queued for (GAP-13), so
 * its reads are scoped and its writes stamped like the request that queued
 * it. Put it under @Process(...):
 *
 *   @Process('send-reminder')
 *   @TenantJob()
 *   async send(job: Job) { ... }
 *
 * A job queued outside any company runs without one (system work).
 */
export function TenantJob(): MethodDecorator {
  return (_target, _key, descriptor: PropertyDescriptor) => {
    const handler = descriptor.value as (job: Job, ...rest: unknown[]) => unknown;
    descriptor.value = function (this: unknown, job: Job, ...rest: unknown[]) {
      const ctx = job?.data?.[JOB_TENANT_KEY] as TenantContextValue | undefined;
      return ctx
        ? TenantContext.run(ctx, () => handler.call(this, job, ...rest))
        : handler.call(this, job, ...rest);
    };
    return descriptor;
  };
}
