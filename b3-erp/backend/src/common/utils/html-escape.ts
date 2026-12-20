/**
 * Escapes text for HTML email bodies. Values from records (titles, names,
 * notes, a lead's details from a web form) go through this so they can't add
 * links, images or forms to a mail the company sends.
 */
export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string,
  );
}

/** Escaped text with line breaks kept. */
export function escapeHtmlLines(value: unknown): string {
  return escapeHtml(value).replace(/\r?\n/g, '<br/>');
}
