/**
 * Links that come from stored data (a document's fileUrl, a carrier's
 * website, ...) are opened through `openUrl`, never `window.open` directly.
 *
 * `window.open('javascript:...')` runs the script in a window of this app's
 * origin, so a record whose link someone set to `javascript:` (or `data:`)
 * would run their code with the viewer's session when the viewer clicks
 * "Open". Only app paths, http(s), mailto and tel links are opened.
 */

const SAFE_SCHEMES = new Set(['http:', 'https:', 'mailto:', 'tel:']);

/** The link if it is safe to open, else null. */
export function safeUrl(url: string | URL | null | undefined): string | null {
  if (url === null || url === undefined) return null;
  const text = String(url).trim();
  if (!text) return null;
  // Browsers ignore control characters and whitespace inside a scheme
  // ("java\tscript:"), so judge the link with them removed.
  const squashed = text.replace(/[\u0000-\u0020\u007f]/g, '');
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(squashed);
  if (!scheme) return text; // a path relative to this app
  return SAFE_SCHEMES.has(scheme[1].toLowerCase() + ':') ? text : null;
}

/**
 * `window.open` for stored links: refuses unsafe schemes, and opens links
 * to other sites without giving them a handle on this window.
 */
export function openUrl(
  url: string | URL | null | undefined,
  target = '_blank',
  features?: string,
): Window | null {
  const safe = safeUrl(url);
  if (!safe || typeof window === 'undefined') return null;
  const external = /^https?:/i.test(safe) && !safe.startsWith(window.location.origin);
  const parts = new Set((features ?? '').split(',').map((f) => f.trim()).filter(Boolean));
  if (external) {
    parts.add('noopener');
    parts.add('noreferrer');
  }
  return window.open(safe, target, parts.size ? Array.from(parts).join(',') : undefined);
}
