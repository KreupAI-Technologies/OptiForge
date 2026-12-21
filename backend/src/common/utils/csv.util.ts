/**
 * CSV cells that are safe to open in a spreadsheet.
 *
 * A cell starting with = + - @ (or a tab / carriage return) runs as a formula
 * in Excel, LibreOffice and Google Sheets, so text typed into the ERP could
 * exfiltrate data or run commands when someone opens an export. Such cells
 * get a leading single quote so they show as text. Plain numbers such as
 * -12.5 are left alone. Same rules as the frontend's src/lib/csv.ts.
 *
 * See https://owasp.org/www-community/attacks/CSV_Injection
 */
const TRIGGER = /^[=+\-@\t\r]/;
const PLAIN_NUMBER = /^[-+]?(\d+([.,]\d+)*|\.\d+)([eE][-+]?\d+)?%?$/;

export function isFormulaLike(text: string): boolean {
  return TRIGGER.test(text) && !PLAIN_NUMBER.test(text.trim());
}

/** Neutralise a cell's text, then quote it for CSV if needed. */
export function csvCell(text: string): string {
  let s = text ?? '';
  if (isFormulaLike(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
