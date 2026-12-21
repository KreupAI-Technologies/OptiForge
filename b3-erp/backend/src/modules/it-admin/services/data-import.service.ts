import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import * as ExcelJS from 'exceljs';
import { Readable } from 'stream';
import { Repository } from 'typeorm';
import { CreateCustomerDto } from '../../core/dto/create-customer.dto';
import { CreateItemDto } from '../../core/dto/create-item.dto';
import { CreateVendorDto } from '../../core/dto/create-vendor.dto';
import { CustomerStatus, CustomerType, CreditRating } from '../../core/entities/customer.entity';
import { ItemStatus, ItemType, ValuationMethod } from '../../core/entities/item.entity';
import { VendorStatus, VendorType } from '../../core/entities/vendor.entity';
import { CustomerService } from '../../core/services/customer.service';
import { ItemService } from '../../core/services/item.service';
import { VendorService } from '../../core/services/vendor.service';
import { BackupRecord } from '../entities/backup-record.entity';

export type ColumnType = 'string' | 'number' | 'boolean' | 'enum';

export interface ImportColumn {
  name: string;
  type: ColumnType;
  required?: boolean;
  values?: string[];
}

interface Dataset {
  key: string;
  label: string;
  keyColumn: string;
  columns: ImportColumn[];
  dto: new () => object;
  exists: (code: string) => Promise<boolean>;
  create: (dto: any) => Promise<unknown>;
}

export interface RowError {
  row: number;
  messages: string[];
}

export const MAX_ROWS = 5000;

const s = (name: string, required = false): ImportColumn => ({ name, type: 'string', required });
const n = (name: string): ImportColumn => ({ name, type: 'number' });
const b = (name: string): ImportColumn => ({ name, type: 'boolean' });
const e = (name: string, en: Record<string, string>): ImportColumn => ({
  name,
  type: 'enum',
  values: Object.values(en),
});

const TRUE = new Set(['true', 'yes', 'y', '1']);
const FALSE = new Set(['false', 'no', 'n', '0']);

/**
 * Turns one sheet row (header -> text) into a typed object for a dataset.
 * Unknown columns and empty cells are dropped; values that can't be read as
 * their type are reported instead of guessed.
 */
export function coerceRow(
  columns: ImportColumn[],
  raw: Record<string, string>,
): { value: Record<string, unknown>; errors: string[] } {
  const value: Record<string, unknown> = {};
  const errors: string[] = [];
  for (const c of columns) {
    const text = (raw[c.name] ?? '').trim();
    if (text === '') {
      if (c.required) errors.push(`${c.name} is required`);
      continue;
    }
    if (c.type === 'number') {
      const v = Number(text.replace(/,/g, ''));
      if (Number.isFinite(v)) value[c.name] = v;
      else errors.push(`${c.name} must be a number (got "${text}")`);
    } else if (c.type === 'boolean') {
      const t = text.toLowerCase();
      if (TRUE.has(t)) value[c.name] = true;
      else if (FALSE.has(t)) value[c.name] = false;
      else errors.push(`${c.name} must be yes or no (got "${text}")`);
    } else if (c.type === 'enum') {
      const match = c.values!.find((v) => v.toLowerCase() === text.toLowerCase());
      if (match) value[c.name] = match;
      else errors.push(`${c.name} must be one of ${c.values!.join(', ')} (got "${text}")`);
    } else {
      value[c.name] = text;
    }
  }
  return { value, errors };
}

/** Reads the first sheet of a .xlsx or a .csv file into header-keyed rows of text. */
export async function readSheet(
  buffer: Buffer,
  filename: string,
): Promise<Array<Record<string, string>>> {
  const wb = new ExcelJS.Workbook();
  let sheet: ExcelJS.Worksheet | undefined;
  if (/\.xlsx$/i.test(filename)) {
    await wb.xlsx.load(buffer as any);
    sheet = wb.worksheets[0];
  } else if (/\.csv$/i.test(filename)) {
    // Keep every cell as text: codes like 0012 or +91... must not become numbers.
    sheet = await wb.csv.read(Readable.from(buffer), { map: (v: unknown) => v } as any);
  } else {
    throw new BadRequestException('Upload a .csv or .xlsx file');
  }
  if (!sheet || sheet.rowCount < 1) return [];
  const text = (v: ExcelJS.CellValue): string => {
    if (v == null) return '';
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    if (typeof v === 'object') {
      if ('text' in v && typeof v.text === 'string') return v.text;
      if ('result' in v) return String(v.result ?? '');
      if ('richText' in v) return v.richText.map((r) => r.text).join('');
      return '';
    }
    return String(v);
  };
  const header = (sheet.getRow(1).values as ExcelJS.CellValue[]).map((v) => text(v).trim());
  const rows: Array<Record<string, string>> = [];
  for (let i = 2; i <= sheet.rowCount; i++) {
    const values = sheet.getRow(i).values as ExcelJS.CellValue[];
    const row: Record<string, string> = {};
    let any = false;
    header.forEach((h, idx) => {
      if (!h) return;
      const t = text(values[idx]);
      if (t.trim() !== '') any = true;
      row[h] = t;
    });
    if (any) rows.push(row);
  }
  return rows;
}

/**
 * Imports master data (customers, vendors, items) from a spreadsheet through
 * the same services and validation as the screens. Preview validates every
 * row (types, the DTO's rules, duplicate codes in the file and in the
 * company) without writing; commit refuses a file with any invalid row, then
 * creates the rows in order and records the run in the import history.
 */
@Injectable()
export class DataImportService {
  private readonly datasets: Dataset[];

  constructor(
    customers: CustomerService,
    vendors: VendorService,
    items: ItemService,
    @InjectRepository(BackupRecord) private readonly history: Repository<BackupRecord>,
  ) {
    this.datasets = [
      {
        key: 'customers',
        label: 'Customers',
        keyColumn: 'customerCode',
        dto: CreateCustomerDto,
        exists: async (code) => !!(await customers.findByCode(code)),
        create: (dto) => customers.create(dto),
        columns: [
          s('customerCode', true),
          s('customerName', true),
          e('customerType', CustomerType),
          e('status', CustomerStatus),
          s('contactPerson'),
          s('email'),
          s('phone'),
          s('mobile'),
          s('website'),
          s('billingAddress'),
          s('billingCity'),
          s('billingState'),
          s('billingCountry'),
          s('billingZipCode'),
          s('shippingAddress'),
          s('shippingCity'),
          s('shippingState'),
          s('shippingCountry'),
          s('shippingZipCode'),
          s('gstNumber'),
          s('panNumber'),
          s('taxId'),
          b('isTaxExempt'),
          n('creditLimit'),
          n('creditDays'),
          e('creditRating', CreditRating),
          s('paymentTerms'),
          s('currency'),
          s('bankName'),
          s('bankAccountNumber'),
          s('ifscCode'),
          s('industry'),
          s('territory'),
          s('customerGroup'),
          s('notes'),
        ],
      },
      {
        key: 'vendors',
        label: 'Vendors',
        keyColumn: 'vendorCode',
        dto: CreateVendorDto,
        exists: async (code) => !!(await vendors.findByCode(code)),
        create: (dto) => vendors.create(dto),
        columns: [
          s('vendorCode', true),
          s('vendorName', true),
          e('vendorType', VendorType),
          e('status', VendorStatus),
          s('contactPerson'),
          s('email'),
          s('phone'),
          s('mobile'),
          s('website'),
          s('address'),
          s('city'),
          s('state'),
          s('country'),
          s('zipCode'),
          s('gstNumber'),
          s('panNumber'),
          s('taxId'),
          b('isTaxDeducted'),
          n('tdsRate'),
          n('paymentTermsDays'),
          s('paymentTerms'),
          s('currency'),
          s('bankName'),
          s('bankAccountNumber'),
          s('ifscCode'),
          s('beneficiaryName'),
          n('leadTimeDays'),
          s('category'),
          s('productsSupplied'),
          s('notes'),
        ],
      },
      {
        key: 'items',
        label: 'Items',
        keyColumn: 'itemCode',
        dto: CreateItemDto,
        exists: async (code) => !!(await items.findByCode(code)),
        create: (dto) => items.create(dto),
        columns: [
          s('itemCode', true),
          s('itemName', true),
          s('itemDescription'),
          e('itemType', ItemType),
          e('status', ItemStatus),
          s('category'),
          s('subCategory'),
          s('brand'),
          s('manufacturer'),
          s('barcode'),
          s('sku'),
          s('hsnCode'),
          s('baseUOM'),
          b('maintainStock'),
          b('trackSerialNumber'),
          b('trackBatchNumber'),
          b('trackExpiryDate'),
          n('reorderLevel'),
          n('reorderQuantity'),
          n('minimumOrderQuantity'),
          n('maximumStock'),
          n('safetyStock'),
          n('leadTimeDays'),
          n('standardCost'),
          n('standardSellingPrice'),
          e('valuationMethod', ValuationMethod),
          b('isTaxable'),
          n('taxRate'),
          s('taxCategory'),
          n('weight'),
          s('weightUOM'),
        ],
      },
    ];
  }

  list() {
    return this.datasets.map((d) => ({
      key: d.key,
      label: d.label,
      keyColumn: d.keyColumn,
      columns: d.columns,
    }));
  }

  private dataset(key: string): Dataset {
    const d = this.datasets.find((x) => x.key === key);
    if (!d) throw new NotFoundException(`Unknown import dataset ${key}`);
    return d;
  }

  /** CSV with the dataset's header row, to fill in. */
  template(key: string): string {
    return `${this.dataset(key)
      .columns.map((c) => c.name)
      .join(',')}\r\n`;
  }

  /** Validates a file; returns the typed rows and every row's problems. Writes nothing. */
  async preview(key: string, buffer: Buffer, filename: string) {
    const d = this.dataset(key);
    const sheet = await readSheet(buffer, filename);
    if (sheet.length > MAX_ROWS) {
      throw new BadRequestException(
        `At most ${MAX_ROWS} rows per file (this one has ${sheet.length})`,
      );
    }
    const known = new Set(d.columns.map((c) => c.name));
    const unknownColumns = sheet.length ? Object.keys(sheet[0]).filter((h) => !known.has(h)) : [];
    const errors: RowError[] = [];
    const rows: Array<Record<string, unknown>> = [];
    const seen = new Map<string, number>();
    for (let i = 0; i < sheet.length; i++) {
      const rowNo = i + 2; // header is row 1
      const { value, errors: msgs } = coerceRow(d.columns, sheet[i]);
      // Columns that failed coercion are already reported; check the rest.
      const failed = new Set(
        d.columns.filter((c) => msgs.some((m) => m.startsWith(`${c.name} `))).map((c) => c.name),
      );
      const problems = await validate(plainToInstance(d.dto, value) as object, {
        skipMissingProperties: false,
      });
      for (const p of problems)
        if (!failed.has(p.property)) msgs.push(...Object.values(p.constraints ?? {}));
      const code = String(value[d.keyColumn] ?? '');
      if (code) {
        if (seen.has(code)) msgs.push(`${d.keyColumn} ${code} repeats row ${seen.get(code)}`);
        else seen.set(code, rowNo);
        if (await d.exists(code)) msgs.push(`${d.keyColumn} ${code} already exists`);
      }
      if (msgs.length) errors.push({ row: rowNo, messages: msgs });
      rows.push(value);
    }
    return {
      dataset: d.key,
      total: rows.length,
      valid: rows.length - errors.length,
      errors,
      unknownColumns,
      rows,
    };
  }

  /** Imports a file that has no invalid rows; stops at the first failure and reports it. */
  async commit(key: string, buffer: Buffer, filename: string) {
    const d = this.dataset(key);
    const check = await this.preview(key, buffer, filename);
    if (!check.total) throw new BadRequestException('The file has no rows');
    if (check.errors.length) {
      throw new BadRequestException({
        message: `${check.errors.length} row(s) need fixing before import`,
        errors: check.errors,
      });
    }
    const startedAt = new Date();
    let imported = 0;
    let failure: { row: number; message: string } | null = null;
    for (let i = 0; i < check.rows.length; i++) {
      try {
        await d.create(plainToInstance(d.dto, check.rows[i]));
        imported++;
      } catch (err) {
        failure = { row: i + 2, message: err instanceof Error ? err.message : String(err) };
        break;
      }
    }
    await this.history.save(
      this.history.create({
        name: `${d.label}: ${filename}`,
        type: 'import',
        status: failure ? 'failed' : 'completed',
        automated: false,
        size: `${imported} of ${check.total} rows`,
        startedAt: startedAt.toISOString(),
        completedAt: new Date().toISOString(),
        duration: `${Math.round((Date.now() - startedAt.getTime()) / 1000)}s`,
      }),
    );
    return { dataset: d.key, total: check.total, imported, failure };
  }
}
