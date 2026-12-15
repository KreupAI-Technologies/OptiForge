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

  /** The company to scope to, or undefined when there is nothing to enforce. */
  companyId(): string | undefined {
    return storage.getStore()?.companyId ?? undefined;
  },
};
