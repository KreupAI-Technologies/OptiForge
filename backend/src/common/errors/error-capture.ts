/**
 * Hands server-side failures (HTTP 5xx, background jobs that gave up) to the
 * error tracker (it-admin ErrorTrackingService) without making the exception
 * filter or the job runner depend on it. Never throws.
 */
export interface CapturedError {
  source: 'http' | 'job';
  error: unknown;
  /** HTTP method, or the queue name for a job. */
  method?: string;
  /** Route pattern (/api/v1/orders/:id) or queue/job name. */
  route?: string;
  path?: string;
  status?: number;
  correlationId?: string;
  companyId?: string | null;
  userId?: string | null;
  at?: Date;
}

type Sink = (e: CapturedError) => void;

const EARLY_LIMIT = 100;
let sink: Sink | null = null;
let early: CapturedError[] = [];

export function captureError(e: CapturedError): void {
  try {
    const event = { ...e, at: e.at ?? new Date() };
    if (sink) sink(event);
    else if (early.length < EARLY_LIMIT) early.push(event);
  } catch {
    // Tracking must never turn one failure into two.
  }
}

/** Installs the tracker and replays what failed before it was ready. */
export function setErrorSink(next: Sink | null): void {
  sink = next;
  if (next) {
    const pending = early;
    early = [];
    for (const e of pending) {
      try {
        next(e);
      } catch {
        // ignore
      }
    }
  }
}
