import { randomUUID } from 'crypto';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import { TenantContext } from '../tenancy/tenant-context';

/**
 * Raises a business event the way the workflow EventBus does, for modules
 * that don't depend on the workflow module: the typed event for its
 * listeners, plus the company-tagged 'workflow.event' envelope that the live
 * feed and notification rules listen to. Listener errors are logged by the
 * emitter, never thrown into the caller's action.
 */
export function announceEvent(
  emitter: EventEmitter2 | undefined,
  type: string,
  payload: Record<string, unknown>,
  companyId?: string | null,
): void {
  if (!emitter) return;
  const ctx = TenantContext.current();
  const event = {
    eventId: randomUUID(),
    timestamp: new Date(),
    userId: ctx?.userId,
    tenantId: companyId ?? ctx?.companyId ?? undefined,
    ...payload,
  };
  try {
    emitter.emit(type, event);
    emitter.emit('workflow.event', { type, payload: event, companyId: event.tenantId ?? null });
  } catch {
    // a listener's failure must not undo the business action
  }
}
