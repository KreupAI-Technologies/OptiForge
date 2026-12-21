/**
 * Form 16 Part B (salary and tax computation) from a payroll tax record of
 * category 'form16'. Part A (TDS deposited, quarterly) is issued through
 * TRACES and is not produced here.
 */
import { BadRequestException } from '@nestjs/common';

// pdfkit ships no bundled types (same approach as common/utils/report-render.util).
// eslint-disable-next-line @typescript-eslint/no-var-requires
const PDFDocument = require('pdfkit');

export const FORM16_READY = ['generated', 'issued', 'downloaded'];

export interface Form16Certificate {
  certificateNumber: string;
  financialYear: string;
  assessmentYear: string;
  employerName: string;
  employerAddress: string;
  employerTan: string;
  employeeName: string;
  employeeCode: string;
  employeePan: string;
  department: string;
  grossSalary: number;
  deductions: number;
  taxableIncome: number;
  taxRelief: number;
  netTaxPayable: number;
  tdsDeducted: number;
}

interface TaxRecordLike {
  id: string;
  category?: string | null;
  status?: string | null;
  employeeName?: string | null;
  employeeCode?: string | null;
  department?: string | null;
  financialYear?: string | null;
  amount?: number | string | null;
  details?: Record<string, unknown> | null;
}

const num = (v: unknown): number => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};
const str = (v: unknown): string => (v === undefined || v === null ? '' : String(v));

/** '2025-26' -> '2026-27'; anything else is shown as given. */
export function assessmentYearOf(fy: string): string {
  const m = /^(\d{4})\s*-\s*(\d{2}|\d{4})$/.exec(fy.trim());
  if (!m) return '';
  const start = Number(m[1]) + 1;
  return `${start}-${String(start + 1).slice(-2)}`;
}

export function form16Certificate(
  record: TaxRecordLike,
  employer: { name?: string | null; address?: string | null },
  employee?: { panNumber?: string | null } | null,
): Form16Certificate {
  if (record.category !== 'form16') throw new BadRequestException('This record is not a Form 16.');
  if (!FORM16_READY.includes(str(record.status))) {
    throw new BadRequestException('Generate the Form 16 before downloading or sending it.');
  }
  const d = record.details ?? {};
  const fy = str(record.financialYear || d.financialYear);
  return {
    certificateNumber: str(d.form16Number) || record.id.slice(0, 8).toUpperCase(),
    financialYear: fy,
    assessmentYear: assessmentYearOf(fy),
    employerName: str(employer.name),
    employerAddress: str(employer.address),
    employerTan: str(d.tanNumber),
    employeeName: str(record.employeeName || d.employeeName),
    employeeCode: str(record.employeeCode || d.employeeId),
    employeePan: str(d.pan) || str(employee?.panNumber),
    department: str(record.department || d.department),
    grossSalary: num(d.totalIncome),
    deductions: num(d.totalDeductions),
    taxableIncome: num(d.taxableIncome) || Math.max(0, num(d.totalIncome) - num(d.totalDeductions)),
    taxRelief: num(d.taxRelief),
    netTaxPayable: num(d.netTaxPayable),
    tdsDeducted: num(d.totalTDS ?? record.amount),
  };
}

const inr = (n: number) =>
  `Rs. ${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** One A4 page per certificate. */
export function renderForm16Pdf(certs: Form16Certificate[]): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    certs.forEach((c, index) => {
      if (index > 0) doc.addPage();
      doc.font('Helvetica-Bold').fontSize(16).text('FORM NO. 16', { align: 'center' });
      doc
        .font('Helvetica')
        .fontSize(9)
        .text(
          '[See rule 31(1)(a)] Certificate under section 203 of the Income-tax Act, 1961 for tax deducted at source on salary',
          { align: 'center' },
        );
      doc.moveDown(0.4);
      doc.font('Helvetica-Bold').fontSize(12).text('PART B (Annexure)', { align: 'center' });
      doc.moveDown(1);

      const pairs: [string, string][] = [
        ['Certificate No.', c.certificateNumber],
        ['Financial year', c.financialYear || '-'],
        ['Assessment year', c.assessmentYear || '-'],
        ['Name of employer', c.employerName || '-'],
        ['Address of employer', c.employerAddress || '-'],
        ['TAN of employer', c.employerTan || '-'],
        ['Name of employee', c.employeeName || '-'],
        ['Employee code', c.employeeCode || '-'],
        ['PAN of employee', c.employeePan || '-'],
        ['Department', c.department || '-'],
      ];
      doc.fontSize(10);
      for (const [k, v] of pairs) {
        const y = doc.y;
        doc.font('Helvetica-Bold').text(k, 50, y, { width: 170 });
        doc.font('Helvetica').text(v, 230, y, { width: 315 });
        doc.moveDown(0.3);
      }

      doc.moveDown(0.8);
      doc.font('Helvetica-Bold').fontSize(11).text('Details of salary paid and tax deducted', 50);
      doc.moveDown(0.4);
      const lines: [string, number][] = [
        ['1. Gross salary', c.grossSalary],
        ['2. Deductions (Chapter VI-A and standard deduction)', c.deductions],
        ['3. Total taxable income (1 - 2)', c.taxableIncome],
        ['4. Relief under section 89 / 87A', c.taxRelief],
        ['5. Net tax payable', c.netTaxPayable],
        ['6. Tax deducted at source', c.tdsDeducted],
        ['7. Tax payable / (refundable) (5 - 6)', c.netTaxPayable - c.tdsDeducted],
      ];
      doc.fontSize(10);
      for (const [k, v] of lines) {
        const y = doc.y;
        doc.font('Helvetica').text(k, 50, y, { width: 330 });
        doc.text(inr(v), 380, y, { width: 165, align: 'right' });
        doc.moveDown(0.35);
      }

      doc.moveDown(1.2);
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#555555')
        .text(
          'Part A of Form 16 (TDS deposited, quarter-wise) is downloaded by the employer from TRACES and is not part of this document.',
          50,
        )
        .text(
          'Generated by the payroll system from the recorded tax computation. Verify before signing.',
          50,
        )
        .fillColor('#000000');
    });

    if (certs.length === 0) doc.text('No Form 16 certificates.');
    doc.end();
  });
}
