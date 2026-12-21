import { TenantContext } from '../../../common/tenancy/tenant-context';
import { AfterSalesEvent } from '../entities/warranty-record.entity';

/** The signed-in user (never taken from a request body). */
export const actor = () => TenantContext.current()?.username ?? 'system';

export const money = (n: number) => (Math.round(n * 100) / 100).toFixed(2);

/** Same day n months later (clamped to the month's last day), minus one day: the last covered day. */
export function periodEnd(start: Date, months: number): Date {
  const s = new Date(start);
  const target = new Date(s.getFullYear(), s.getMonth() + months, 1, s.getHours(), s.getMinutes());
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(s.getDate(), last));
  target.setDate(target.getDate() - 1);
  target.setHours(23, 59, 59, 0);
  return target;
}

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export const daysBetween = (a: Date, b: Date) =>
  Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / 86_400_000);

export function pushEvent(
  row: { timeline: AfterSalesEvent[] },
  action: string,
  note?: string | null,
) {
  row.timeline = [
    ...(row.timeline ?? []),
    { at: new Date().toISOString(), by: actor(), action, note: note ?? null },
  ];
}
