import { createHash } from 'crypto';

/**
 * How server errors are grouped: same error class, same message once ids
 * and numbers are taken out, same route and same first application stack
 * frame = one issue.
 */
export function normaliseMessage(message: string): string {
  return message
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<id>')
    .replace(/\b[0-9a-f]{24,}\b/gi, '<hex>')
    .replace(/(["'])(?:(?!\1).){1,200}\1/g, '<str>')
    .replace(/\d+(\.\d+)?/g, '<n>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300);
}

/** First stack frame in our own code (not node_modules or node internals), without line:column. */
export function topFrame(stack: string | undefined): string | null {
  if (!stack) return null;
  for (const line of stack.split('\n').slice(1)) {
    const l = line.trim();
    if (!l.startsWith('at ')) continue;
    if (l.includes('node_modules') || l.includes('node:internal') || l.includes('(internal/'))
      continue;
    return l
      .replace(/:\d+:\d+\)?$/, '')
      .replace(/^at /, '')
      .replace(/\s*\(.*[\\/](src|dist)[\\/]/, ' (')
      .slice(0, 300);
  }
  return null;
}

export interface ErrorParts {
  name: string;
  message: string;
  stack?: string;
}

export function partsOf(error: unknown): ErrorParts {
  if (error instanceof Error)
    return { name: error.name || 'Error', message: error.message || '', stack: error.stack };
  if (typeof error === 'string') return { name: 'Error', message: error };
  try {
    return { name: 'NonError', message: JSON.stringify(error)?.slice(0, 1000) ?? String(error) };
  } catch {
    return { name: 'NonError', message: String(error) };
  }
}

export function fingerprintOf(
  source: string,
  route: string | undefined,
  parts: ErrorParts,
): string {
  const key = [
    source,
    route ?? '',
    parts.name,
    normaliseMessage(parts.message),
    topFrame(parts.stack) ?? '',
  ].join('|');
  return createHash('sha1').update(key).digest('hex');
}

/** Stacks can carry file paths and SQL; keep a bounded sample for system admins. */
export function trimStack(stack: string | undefined, max = 8000): string | null {
  return stack ? stack.slice(0, max) : null;
}
