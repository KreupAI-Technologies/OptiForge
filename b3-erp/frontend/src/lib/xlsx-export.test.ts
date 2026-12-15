/**
 * @jest-environment node
 */
import { read, toXlsxBuffer, utils } from './xlsx-export';

describe('xlsx-export (exceljs replacement for SheetJS)', () => {
  it('round-trips sheets, keeps column widths and never writes formulas', async () => {
    const wb = utils.book_new();
    const ws = utils.json_to_sheet([
      { Name: 'Asha', Amount: 1200, Note: '=HYPERLINK("http://evil","x")' },
      { Name: 'Ravi', Amount: 300.5 },
    ]);
    ws['!cols'] = [{ wch: 20 }, { wch: 12 }];
    utils.book_append_sheet(wb, ws, 'Expenses');
    utils.book_append_sheet(wb, utils.aoa_to_sheet([['Title'], ['Total', 1500.5]]), 'Summary');

    const back = await read(await toXlsxBuffer(wb));
    expect(back.SheetNames).toEqual(['Expenses', 'Summary']);
    expect(utils.sheet_to_json(back.Sheets.Expenses)).toEqual([
      { Name: 'Asha', Amount: 1200, Note: '=HYPERLINK("http://evil","x")' },
      { Name: 'Ravi', Amount: 300.5 },
    ]);
    expect(back.Sheets.Summary.rows[1]).toEqual(['Total', 1500.5]);

    const ExcelJS = require('exceljs');
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(await toXlsxBuffer(wb));
    const sheet = book.getWorksheet('Expenses');
    expect(sheet.getColumn(1).width).toBe(20);
    expect(sheet.getCell('C2').formula).toBeUndefined();
    expect(sheet.getCell('C2').type).toBe(ExcelJS.ValueType.String);
  });

  it('keeps sheet names within Excel limits and unique', () => {
    const wb = utils.book_new();
    utils.book_append_sheet(wb, utils.aoa_to_sheet([]), 'A very long sheet name that Excel would reject');
    utils.book_append_sheet(wb, utils.aoa_to_sheet([]), 'A very long sheet name that Excel would reject');
    expect(wb.SheetNames.every((n) => n.length <= 31)).toBe(true);
    expect(new Set(wb.SheetNames).size).toBe(2);
  });
});
