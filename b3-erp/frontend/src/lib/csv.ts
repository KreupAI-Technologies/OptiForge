/**
 * Protection against CSV / spreadsheet formula injection.
 *
 * A cell that starts with = + - @ (or a tab / carriage return before one) is
 * run as a formula when the file is opened in Excel, LibreOffice or Google
 * Sheets. Text typed into the ERP (a customer name, a remark) could then
 * exfiltrate data or launch commands on the machine of whoever opens the
 * export. Prefixing such cells with a single quote makes the spreadsheet show
 * them as plain text. Plain numbers such as -12.5 are left alone.
 *
 * See https://owasp.org/www-community/attacks/CSV_Injection
 */

const TRIGGER = /^[=+\-@\t\r]/;
const PLAIN_NUMBER = /^[-+]?(\d+([.,]\d+)*|\.\d+)([eE][-+]?\d+)?%?$/;

/** True when a field's text would be read as a formula. */
export function isFormulaLike(text: string): boolean {
  return TRIGGER.test(text) && !PLAIN_NUMBER.test(text.trim());
}

/** Neutralise one cell value, then quote it for CSV if needed. */
export function csvCell(value: unknown): string {
  let s =
    value === null || value === undefined
      ? ''
      : typeof value === 'object'
        ? value instanceof Date
          ? value.toISOString()
          : JSON.stringify(value)
        : String(value);
  if (isFormulaLike(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Build CSV text from rows of cell values, neutralising every cell. */
export function toCsv(rows: unknown[][], lineBreak = '\n'): string {
  return rows.map((r) => r.map(csvCell).join(',')).join(lineBreak);
}

/**
 * Neutralise formula-like fields in CSV text that was already built.
 *
 * Walks the text with RFC 4180 rules (quoted fields may hold commas, quotes
 * and line breaks) and inserts a single quote at the start of each field
 * whose value would be read as a formula, inside the quotes when the field
 * is quoted. Nothing else changes, so the column layout is preserved. This
 * is the safety net for exports that build CSV by hand; new code should use
 * csvCell / toCsv.
 */
export function neutralizeCsvFormulas(csv: string): string {
  if (typeof csv !== 'string' || csv === '') return csv;
  let out = '';
  let i = 0;
  const n = csv.length;
  // A leading BOM is not part of the first field.
  if (csv.charCodeAt(0) === 0xfeff) {
    out = '﻿';
    i = 1;
  }
  while (i <= n) {
    // At the start of a field.
    if (csv[i] === '"') {
      // Quoted field: find its end, reading "" as an escaped quote.
      let j = i + 1;
      let value = '';
      while (j < n) {
        if (csv[j] === '"') {
          if (csv[j + 1] === '"') {
            value += '"';
            j += 2;
            continue;
          }
          break;
        }
        value += csv[j];
        j++;
      }
      out += isFormulaLike(value) ? `"'${csv.slice(i + 1, j)}` : csv.slice(i, j);
      i = j; // at the closing quote (or end)
      // Copy the closing quote and anything up to the delimiter as-is.
      let k = i;
      while (k < n && csv[k] !== ',' && csv[k] !== '\n' && csv[k] !== '\r') k++;
      out += csv.slice(i, k);
      i = k;
    } else {
      let k = i;
      while (k < n && csv[k] !== ',' && csv[k] !== '\n' && csv[k] !== '\r') k++;
      const value = csv.slice(i, k);
      out += isFormulaLike(value) ? `'${value}` : value;
      i = k;
    }
    if (i >= n) break;
    // Copy the delimiter (",", "\n" or "\r\n").
    if (csv[i] === '\r' && csv[i + 1] === '\n') {
      out += '\r\n';
      i += 2;
    } else {
      out += csv[i];
      i += 1;
    }
    if (i === n) break; // trailing delimiter: no empty field to inspect
  }
  return out;
}
