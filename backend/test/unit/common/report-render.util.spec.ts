import ExcelJS from 'exceljs';
import {
  contentTypeFor,
  fileExtensionFor,
  normalizeFormat,
  renderCsv,
  renderExcel,
  renderPdf,
  renderReport,
  safeFileName,
  ReportDefinition,
} from '../../../src/common/utils/report-render.util';

describe('report-render util', () => {
  const def: ReportDefinition = {
    title: 'Stock valuation, Plant 1',
    subtitle: 'As of 31 Jan 2026',
    companyLabel: 'B3 MACBIS',
    generatedAt: new Date('2026-02-01T10:00:00Z'),
    columns: [
      { key: 'item', header: 'Item' },
      { key: 'qty', header: 'Qty', numeric: true },
      { key: 'value', header: 'Value', numeric: true, width: 18 },
      { key: 'asOf', header: 'As of' },
      { key: 'meta', header: 'Meta' },
    ],
    rows: [
      {
        item: 'Sink, "deluxe"',
        qty: 4,
        value: 1234.5,
        asOf: new Date('2026-01-31T00:00:00Z'),
        meta: { bin: 'A1' },
      },
      { item: 'Burner\nring', qty: null, value: undefined, asOf: '2026-01-31', meta: null },
    ],
    summary: { 'Total value': 1234.5, Items: 2 },
  };

  it('maps formats to content types and extensions', () => {
    expect(contentTypeFor('pdf')).toBe('application/pdf');
    expect(contentTypeFor('csv')).toBe('text/csv');
    expect(contentTypeFor('excel')).toContain('spreadsheetml');
    expect(fileExtensionFor('pdf')).toBe('pdf');
    expect(fileExtensionFor('csv')).toBe('csv');
    expect(fileExtensionFor('excel')).toBe('xlsx');
  });

  it('normalises requested formats, defaulting to pdf', () => {
    expect(normalizeFormat()).toBe('pdf');
    expect(normalizeFormat('XLSX')).toBe('excel');
    expect(normalizeFormat('xls')).toBe('excel');
    expect(normalizeFormat('excel')).toBe('excel');
    expect(normalizeFormat('csv')).toBe('csv');
    expect(normalizeFormat('docx')).toBe('pdf');
  });

  it('builds safe file names', () => {
    expect(safeFileName('Stock valuation, Plant 1')).toBe('stock-valuation-plant-1');
    expect(safeFileName('../../etc/passwd')).toBe('etc-passwd');
    expect(safeFileName('!!!')).toBe('report');
    expect(safeFileName('x'.repeat(200))).toHaveLength(80);
  });

  it('renders CSV with quoting, dates, decimals, objects and blanks', () => {
    const lines = renderCsv(def).toString('utf-8').split('\r\n');
    expect(lines[0]).toBe('Item,Qty,Value,As of,Meta');
    expect(lines[1]).toBe('"Sink, ""deluxe""",4,1234.50,2026-01-31,"{""bin"":""A1""}"');
    expect(lines[2]).toBe('"Burner\nring",,,2026-01-31,');
  });

  it('renders an Excel workbook with title, header and data rows', async () => {
    const buf = await renderExcel(def);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as any);
    const sheet = wb.worksheets[0];
    expect(sheet.name).toBe(def.title.slice(0, 31));
    const values = sheet
      .getSheetValues()
      .filter(Boolean)
      .map((r: any) => r.filter((v: any) => v !== undefined));
    expect(values[0]).toEqual([def.title]);
    expect(values.some((r: any[]) => r.includes('Item') && r.includes('Qty'))).toBe(true);
  });

  it('renders a PDF document', async () => {
    const buf = await renderPdf(def);
    expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('renders a PDF with no rows and no summary', async () => {
    const buf = await renderPdf({ title: 'Empty', columns: [{ key: 'a', header: 'A' }], rows: [] });
    expect(buf.length).toBeGreaterThan(0);
  });

  it('dispatches renderReport by format', async () => {
    expect((await renderReport(def, 'csv')).toString()).toContain('Item,Qty');
    expect((await renderReport(def, 'pdf')).subarray(0, 4).toString()).toBe('%PDF');
    expect((await renderReport(def, 'excel')).subarray(0, 2).toString()).toBe('PK');
  });
});

it('writes an Excel report whose title is not a valid sheet name', async () => {
  await expect(
    renderReport(
      { title: 'Win / Loss Report', columns: [{ header: 'A', key: 'a' }], rows: [{ a: 1 }] } as any,
      'excel',
    ),
  ).resolves.toBeInstanceOf(Buffer);
});
