/**
 * Small spreadsheet helper with the parts of the SheetJS API this app used
 * (utils.json_to_sheet / aoa_to_sheet / book_new / book_append_sheet /
 * sheet_to_json, writeFile, read), built on exceljs.
 *
 * The npm "xlsx" package is no longer maintained there and has unfixed
 * prototype-pollution and ReDoS advisories for files it parses, so it was
 * replaced. exceljs is loaded on demand, so pages that never export don't
 * pay for it. Strings are written as text, never as formulas.
 */

export type CellValue = string | number | boolean | Date | null | undefined;

export interface WorkSheet {
  rows: CellValue[][];
  '!cols'?: { wch?: number; width?: number }[];
}

export interface WorkBook {
  SheetNames: string[];
  Sheets: Record<string, WorkSheet>;
}

function toCell(value: unknown): CellValue {
  if (value === null || value === undefined) return value as null | undefined;
  if (value instanceof Date || typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'string') return value;
  return String(value);
}

export const utils = {
  book_new(): WorkBook {
    return { SheetNames: [], Sheets: {} };
  },

  book_append_sheet(wb: WorkBook, ws: WorkSheet, name?: string): void {
    let sheetName = (name || `Sheet${wb.SheetNames.length + 1}`).slice(0, 31);
    if (wb.Sheets[sheetName]) sheetName = `${sheetName.slice(0, 28)}_${wb.SheetNames.length + 1}`;
    wb.SheetNames.push(sheetName);
    wb.Sheets[sheetName] = ws;
  },

  aoa_to_sheet(data: unknown[][]): WorkSheet {
    return { rows: data.map((row) => (row ?? []).map(toCell)) };
  },

  json_to_sheet(data: Record<string, unknown>[]): WorkSheet {
    const header: string[] = [];
    for (const row of data) {
      for (const key of Object.keys(row ?? {})) if (!header.includes(key)) header.push(key);
    }
    return { rows: [header, ...data.map((row) => header.map((h) => toCell(row?.[h])))] };
  },

  /** Rows as objects keyed by the first row; empty rows are skipped. */
  sheet_to_json<T = Record<string, CellValue>>(ws: WorkSheet): T[] {
    const [header = [], ...body] = ws.rows;
    const keys = header.map((h) => (h === null || h === undefined ? '' : String(h)));
    return body
      .filter((row) => row.some((v) => v !== null && v !== undefined && v !== ''))
      .map((row) => {
        const obj: Record<string, CellValue> = {};
        keys.forEach((k, i) => {
          if (k && row[i] !== undefined && row[i] !== null && row[i] !== '') obj[k] = row[i];
        });
        return obj as T;
      });
  },
};

// The prebuilt browser bundle: the package's main entry is the Node build,
// which pulls in Node-only modules (streams, optional S3 support) that the
// browser bundle neither needs nor can resolve.
async function loadExcelJs() {
  // @ts-expect-error: the dist bundle ships without its own type declarations
  const mod: any = await import('exceljs/dist/exceljs.min.js');
  return mod.default ?? mod;
}

export async function toXlsxBuffer(wb: WorkBook): Promise<ArrayBuffer> {
  const ExcelJS = await loadExcelJs();
  const book = new ExcelJS.Workbook();
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    const sheet = book.addWorksheet(name);
    for (const row of ws.rows) sheet.addRow(row.map((v) => (v === undefined ? null : v)));
    (ws['!cols'] ?? []).forEach((col, i) => {
      const width = col?.wch ?? col?.width;
      if (width) sheet.getColumn(i + 1).width = width;
    });
  }
  return book.xlsx.writeBuffer();
}

/** Builds the workbook and starts a browser download. */
export function writeFile(wb: WorkBook, filename: string): Promise<void> {
  return toXlsxBuffer(wb)
    .then((buffer) => {
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    })
    .catch((err) => {
      console.error('Excel export failed', err);
      throw err;
    });
}

function plain(value: unknown): CellValue {
  if (value === null || value === undefined) return null;
  if (value instanceof Date || typeof value !== 'object') return value as CellValue;
  const v = value as Record<string, any>;
  if ('result' in v) return plain(v.result);
  if (Array.isArray(v.richText)) return v.richText.map((t: any) => t.text).join('');
  if ('text' in v) return String(v.text);
  if ('error' in v) return null;
  return String(value);
}

/** Reads an .xlsx file (ArrayBuffer) into the same shape. */
export async function read(data: ArrayBuffer): Promise<WorkBook> {
  const ExcelJS = await loadExcelJs();
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(data);
  const wb = utils.book_new();
  book.eachSheet((sheet: any) => {
    const rows: CellValue[][] = [];
    sheet.eachRow({ includeEmpty: true }, (row: any, rowNumber: number) => {
      const values: CellValue[] = [];
      row.eachCell({ includeEmpty: true }, (cell: any, col: number) => {
        values[col - 1] = plain(cell.value);
      });
      rows[rowNumber - 1] = values;
    });
    utils.book_append_sheet(wb, { rows: Array.from(rows, (r) => r ?? []) }, sheet.name);
  });
  return wb;
}
