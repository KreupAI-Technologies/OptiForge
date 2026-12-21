import { BadRequestException } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import {
  coerceRow,
  DataImportService,
  ImportColumn,
  readSheet,
} from '../../../src/modules/it-admin/services/data-import.service';

const cols: ImportColumn[] = [
  { name: 'code', type: 'string', required: true },
  { name: 'qty', type: 'number' },
  { name: 'active', type: 'boolean' },
  { name: 'kind', type: 'enum', values: ['raw_material', 'finished_goods'] },
];

describe('coerceRow', () => {
  it('types values and drops empty cells', () => {
    const r = coerceRow(cols, {
      code: ' A1 ',
      qty: '1,250.5',
      active: 'Yes',
      kind: 'RAW_MATERIAL',
      extra: 'x',
    });
    expect(r.errors).toEqual([]);
    expect(r.value).toEqual({ code: 'A1', qty: 1250.5, active: true, kind: 'raw_material' });
  });

  it('reports instead of guessing', () => {
    const r = coerceRow(cols, { code: '', qty: 'ten', active: 'maybe', kind: 'other' });
    expect(r.errors).toHaveLength(4);
    expect(r.errors[0]).toBe('code is required');
  });
});

describe('readSheet', () => {
  it('keeps CSV cells as text and skips blank rows', async () => {
    const rows = await readSheet(Buffer.from('code,phone\r\n0012,+9198\r\n,\r\nB2,5\r\n'), 'x.csv');
    expect(rows).toEqual([
      { code: '0012', phone: '+9198' },
      { code: 'B2', phone: '5' },
    ]);
  });

  it('reads the first sheet of an xlsx', async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('S');
    ws.addRow(['code', 'qty']);
    ws.addRow(['A', 3]);
    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    expect(await readSheet(buf, 'x.xlsx')).toEqual([{ code: 'A', qty: '3' }]);
  });

  it('refuses other files', async () => {
    await expect(readSheet(Buffer.from('x'), 'x.pdf')).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('DataImportService', () => {
  const existing = new Set(['C-OLD']);
  const created: any[] = [];
  const customers = {
    findByCode: async (c: string) => (existing.has(c) ? { id: '1' } : null),
    create: async (dto: any) => {
      if (dto.customerCode === 'C-BOOM') throw new Error('boom');
      created.push(dto);
      return dto;
    },
  };
  const none = { findByCode: async () => null, create: async () => ({}) };
  const saved: any[] = [];
  const history = { create: (x: any) => x, save: async (x: any) => saved.push(x) };
  const svc = new DataImportService(customers as any, none as any, none as any, history as any);
  const csv = (s: string) => Buffer.from(s);

  beforeEach(() => {
    created.length = 0;
    saved.length = 0;
  });

  it('previews DTO, duplicate and existing-code errors without writing', async () => {
    const file = csv(
      'customerCode,customerName,email,creditLimit\r\nC1,Acme,a@b.co,100\r\nC1,Again,,\r\nC-OLD,Old,,\r\nC2,Bad mail,not-an-email,\r\nC3,Z,,ten\r\n',
    );
    const r = await svc.preview('customers', file, 'c.csv');
    expect(r.total).toBe(5);
    expect(r.valid).toBe(1);
    expect(r.errors.map((e) => e.row)).toEqual([3, 4, 5, 6]);
    // A type error and a DTO rule on another column are both reported, once each.
    expect(r.errors[3].messages).toHaveLength(2);
    expect(r.errors[3].messages[0]).toMatch(/creditLimit must be a number/);
    expect(r.errors[0].messages[0]).toMatch(/repeats row 2/);
    expect(r.errors[1].messages[0]).toMatch(/already exists/);
    expect(r.rows[0]).toEqual({
      customerCode: 'C1',
      customerName: 'Acme',
      email: 'a@b.co',
      creditLimit: 100,
    });
    expect(created).toEqual([]);
  });

  it('commit refuses a file with invalid rows', async () => {
    await expect(
      svc.commit('customers', csv('customerCode,customerName\r\nC-OLD,x\r\n'), 'c.csv'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(saved).toEqual([]);
  });

  it('commit creates rows in order, stops at a failure and records history', async () => {
    const r = await svc.commit(
      'customers',
      csv('customerCode,customerName\r\nC5,Alpha\r\nC-BOOM,Beta\r\nC6,Gamma\r\n'),
      'c.csv',
    );
    expect(r).toMatchObject({ total: 3, imported: 1, failure: { row: 3, message: 'boom' } });
    expect(created.map((c) => c.customerCode)).toEqual(['C5']);
    expect(saved[0]).toMatchObject({ type: 'import', status: 'failed', size: '1 of 3 rows' });
  });

  it('unknown datasets are 404', () => {
    expect(() => svc.template('payroll')).toThrow(/Unknown import dataset/);
    expect(svc.template('items').startsWith('itemCode,itemName,')).toBe(true);
  });
});
