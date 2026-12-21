/**
 * Recipients of a logistics notification (pickup request to a transporter,
 * delivery note to the site team): cleaning what the screen sends and
 * deciding who can actually be reached by email.
 */
export interface NotifyRecipient {
  name: string;
  role?: string;
  phone?: string;
  email?: string;
  /** Where the contact came from (carrier, driver, installer, site contact, manual). */
  source?: string;
}

export interface DeliveryResult extends NotifyRecipient {
  delivered: boolean;
  reason?: string;
}

const EMAIL = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[A-Za-z]{2,}$/;

export function isEmail(v: unknown): v is string {
  return typeof v === 'string' && EMAIL.test(v.trim());
}

/** Drops empty entries and repeats (same email, or same name and phone). */
export function normalizeRecipients(raw: unknown): NotifyRecipient[] {
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const seen = new Set<string>();
  const out: NotifyRecipient[] = [];
  for (const r of list) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    const str = (k: string) =>
      typeof o[k] === 'string' && (o[k] as string).trim()
        ? (o[k] as string).trim().slice(0, 200)
        : undefined;
    const email = str('email');
    const rec: NotifyRecipient = {
      name: str('name') ?? email ?? '',
      role: str('role'),
      phone: str('phone'),
      email: email && isEmail(email) ? email.toLowerCase() : undefined,
      source: str('source'),
    };
    if (!rec.name && !rec.email && !rec.phone) continue;
    const key = rec.email ?? `${rec.name}|${rec.phone ?? ''}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(rec);
  }
  return out;
}

/** Overall outcome from per-recipient results. */
export function deliveryStatus(results: DeliveryResult[]): 'sent' | 'partially_sent' | 'failed' {
  const ok = results.filter((r) => r.delivered).length;
  if (ok === 0) return 'failed';
  return ok === results.length ? 'sent' : 'partially_sent';
}

export function escapeHtml(s: string): string {
  return s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
}
