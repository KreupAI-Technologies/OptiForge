/** Shared request helpers for the CPQ API clients: no mock fallbacks. */
import apiClient from '@/lib/api-client';

export { apiClient };

export function apiError(err: any, fallback: string): Error {
  const data = err?.response?.data;
  const msg = Array.isArray(data?.message) ? data.message.join('; ') : data?.message;
  return new Error(msg || err?.message || fallback);
}

export async function call<T>(fn: () => Promise<{ data: T }>, fallback: string): Promise<T> {
  try {
    return (await fn()).data;
  } catch (err) {
    throw apiError(err, fallback);
  }
}

/** Error text for a caught error, for toasts and banners. */
export function errorText(err: unknown, fallback = 'Something went wrong'): string {
  return err instanceof Error && err.message ? err.message : fallback;
}
