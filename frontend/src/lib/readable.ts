import { dateText, dateTimeText } from './date-text';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const TIMESTAMP = /^\d{4}-\d\d-\d\dT\d\d:\d\d/;

/**
 * A value of the API as a reader should see it: a timestamp as a date, and
 * `missing` for a database id, which says nothing to anyone. The rest is unchanged.
 */
export function readable(value: unknown, missing = ''): string {
  const text = String(value ?? '');
  if (UUID.test(text)) return missing;
  if (!TIMESTAMP.test(text)) return text;
  return /T00:00(:00(\.0+)?)?Z?$/.test(text) ? dateText(text) : dateTimeText(text);
}

/** A code such as `closed_won` or `leadsTarget` as words: "Closed won", "Leads target". */
export function codeText(code: string | null | undefined): string {
  const words = readable(code)
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim();
  return words ? words[0].toUpperCase() + words.slice(1).toLowerCase() : '';
}
