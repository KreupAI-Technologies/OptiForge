import { AsyncLocalStorage } from 'async_hooks';

/** Per-request values that every log line should carry. */
export interface RequestContextValue {
  correlationId: string;
}

const storage = new AsyncLocalStorage<RequestContextValue>();

export const RequestContext = {
  run<T>(value: RequestContextValue, fn: () => T): T {
    return storage.run(value, fn);
  },
  correlationId(): string | undefined {
    return storage.getStore()?.correlationId;
  },
};
