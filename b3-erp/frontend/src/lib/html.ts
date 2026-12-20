/**
 * Escapes text for HTML built as a string (print windows, downloaded
 * letters). Every value from a record goes through this: a print window
 * opened with window.open('') shares this app's origin, so markup in a
 * stored name or note would otherwise run as script there.
 */
export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string,
  );
}
