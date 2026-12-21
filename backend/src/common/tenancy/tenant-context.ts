import { AsyncLocalStorage } from 'async_hooks';

/**
 * The company every database read and write in the current request is scoped
 * to. Set by TenantInterceptor from the authenticated user, never from what
 * the client sends.
 *
 * companyId === null means "not scoped": only a system admin who did not pick a
 * company gets that. Code running outside a request (Bull jobs, seeders,
 * migrations) has no context at all and is not scoped either.
 */
export interface TenantContextValue {
  companyId: string | null;
  userId?: string;
  /** Login name and linked employee record, for separation-of-duties checks. */
  username?: string;
  employeeId?: string | null;
  isSystemAdmin: boolean;
}

const storage = new AsyncLocalStorage<TenantContextValue>();

export const TenantContext = {
  run<T>(value: TenantContextValue, fn: () => T): T {
    return storage.run(value, fn);
  },

  current(): TenantContextValue | undefined {
    return storage.getStore();
  },

  /** Runs `fn` outside any request's context, as a scheduled job would run. */
  outside<T>(fn: () => T): T {
    return storage.exit(fn);
  },

  /** The company to scope to, or undefined when there is nothing to enforce. */
  companyId(): string | undefined {
    return storage.getStore()?.companyId ?? undefined;
  },
};

/**
 * The signed-in user's company. Code that used to fall back to a made-up id
 * ('default', 'company-1', 'test') when the client sent no companyId calls this
 * instead, so a missing query parameter no longer means "another company".
 * The fallback is kept only for callers with no company context (scripts,
 * a system admin who picked no company).
 */
/**
 * Who is acting: the signed-in user's login name. A name sent by the client is
 * used only when there is no signed-in user (jobs, scripts), so a request can
 * no longer record someone else (or "Current User") as approver or author.
 */
export function actorOr(value: string | null | undefined, fallback = 'system'): string {
  return TenantContext.current()?.username || (value && value.trim()) || fallback;
}

export function companyOr(value: string | null | undefined, fallback: string): string {
  return TenantContext.companyId() ?? (value || fallback);
}

/**
 * Runs scheduled work (a @Cron sweep, a timer) as one company: every TypeORM
 * read and write inside is scoped to it, and Bull jobs queued inside carry it.
 * A cron has no request, so without this its queries see every company.
 */
export function runAsCompany<T>(companyId: string, actor: string, fn: () => T): T {
  return TenantContext.run(
    { companyId, userId: 'system', username: actor, isSystemAdmin: false },
    fn,
  );
}
