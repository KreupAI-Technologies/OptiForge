import { ConsoleLogger, LogLevel } from '@nestjs/common';
import { TenantContext } from '../tenancy/tenant-context';
import { RequestContext } from './request-context';

/**
 * Application logger.
 *
 *   LOG_FORMAT  json | text. Default: json when NODE_ENV=production, so
 *               Azure Monitor, CloudWatch, Loki or any log shipper can index
 *               the fields; text for local development.
 *   LOG_LEVEL   error | warn | log | debug | verbose (and everything above it).
 *               Default: log in production, warn in development.
 *               NEST_VERBOSE=1 still means verbose.
 *
 * Every line carries the request's correlation id and, once the user is
 * known, their company and user id.
 */
const LEVELS: LogLevel[] = ['error', 'warn', 'log', 'debug', 'verbose'];

// Framework start-up chatter (hundreds of route-mapping lines) is noise at
// the default level; keep it for debug.
const STARTUP_CONTEXTS = new Set(['RoutesResolver', 'RouterExplorer', 'InstanceLoader']);

export function logLevels(env: NodeJS.ProcessEnv = process.env): LogLevel[] {
  if (env.NEST_VERBOSE === '1') {
    return LEVELS;
  }
  const wanted = (env.LOG_LEVEL ?? '').trim().toLowerCase() as LogLevel;
  const idx = LEVELS.indexOf(wanted);
  if (idx >= 0) {
    return LEVELS.slice(0, idx + 1);
  }
  return env.NODE_ENV === 'production' ? LEVELS.slice(0, 3) : LEVELS.slice(0, 2);
}

export function logFormat(env: NodeJS.ProcessEnv = process.env): 'json' | 'text' {
  const f = (env.LOG_FORMAT ?? '').trim().toLowerCase();
  if (f === 'json' || f === 'text') {
    return f;
  }
  return env.NODE_ENV === 'production' ? 'json' : 'text';
}

const LEVEL_NAMES: Record<string, string> = {
  log: 'info',
  error: 'error',
  warn: 'warn',
  debug: 'debug',
  verbose: 'trace',
  fatal: 'fatal',
};

export class AppLogger extends ConsoleLogger {
  private readonly json: boolean;
  private readonly showStartup: boolean;

  constructor(
    env: NodeJS.ProcessEnv = process.env,
    private readonly write: (line: string) => void = (line) => process.stdout.write(line + '\n'),
  ) {
    super();
    const levels = logLevels(env);
    this.setLogLevels(levels);
    this.json = logFormat(env) === 'json';
    this.showStartup = levels.includes('debug');
  }

  protected printMessages(
    messages: unknown[],
    context = '',
    logLevel: LogLevel = 'log',
    writeStreamType?: 'stdout' | 'stderr',
  ): void {
    if (!this.showStartup && logLevel === 'log' && STARTUP_CONTEXTS.has(context)) {
      return;
    }
    if (!this.json) {
      super.printMessages(messages, context, logLevel, writeStreamType);
      return;
    }
    for (const message of messages) {
      this.write(JSON.stringify(this.entry(message, context, logLevel)));
    }
  }

  // Nest passes the stack of logger.error(msg, stack, context) separately.
  protected printStackTrace(stack: string): void {
    if (!this.json) {
      super.printStackTrace(stack);
      return;
    }
    if (stack) {
      this.write(JSON.stringify(this.entry({ msg: 'stack', stack }, '', 'error')));
    }
  }

  entry(message: unknown, context: string, logLevel: LogLevel): Record<string, unknown> {
    const tenant = TenantContext.current();
    const base: Record<string, unknown> = {
      ts: new Date().toISOString(),
      level: LEVEL_NAMES[logLevel] ?? logLevel,
      context: context || undefined,
      correlationId: RequestContext.correlationId(),
      companyId: tenant?.companyId ?? undefined,
      userId: tenant?.userId,
    };
    if (message instanceof Error) {
      return { ...base, msg: message.message, error: message.name, stack: message.stack };
    }
    if (message && typeof message === 'object') {
      return { ...base, ...(message as Record<string, unknown>) };
    }
    return { ...base, msg: String(message) };
  }
}
