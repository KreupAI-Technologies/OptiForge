import { BadRequestException } from '@nestjs/common';
import {
  assessmentYearOf,
  form16Certificate,
  renderForm16Pdf,
} from '../../../src/modules/hr/services/form16-document';

describe('Form 16 document', () => {
  const record = {
    id: '0b0c4a8e-1111-4222-8333-944455556666',
    category: 'form16',
    status: 'generated',
    employeeName: 'Asha Rao',
    employeeCode: 'EMP-7',
    financialYear: '2025-26',
    amount: 41000,
    details: {
      totalIncome: 900000,
      totalDeductions: 200000,
      taxRelief: 0,
      netTaxPayable: 42000,
      form16Number: 'F16-25-007',
      tanNumber: 'BLRA12345B',
    },
  };

  it('derives assessment year', () => {
    expect(assessmentYearOf('2025-26')).toBe('2026-27');
    expect(assessmentYearOf('2025-2026')).toBe('2026-27');
    expect(assessmentYearOf('FY25')).toBe('');
  });

  it('builds a certificate from the record, PAN from the employee when missing', () => {
    const c = form16Certificate(
      record,
      { name: 'Acme', address: 'Pune' },
      { panNumber: 'ABCDE1234F' },
    );
    expect(c).toMatchObject({
      certificateNumber: 'F16-25-007',
      assessmentYear: '2026-27',
      employerName: 'Acme',
      employerTan: 'BLRA12345B',
      employeePan: 'ABCDE1234F',
      grossSalary: 900000,
      taxableIncome: 700000,
      tdsDeducted: 41000,
    });
  });

  it('refuses drafts and other categories', () => {
    expect(() => form16Certificate({ ...record, status: 'draft' }, {})).toThrow(
      BadRequestException,
    );
    expect(() => form16Certificate({ ...record, category: 'tds' }, {})).toThrow(
      BadRequestException,
    );
  });

  it('renders a PDF', async () => {
    const pdf = await renderForm16Pdf([form16Certificate(record, { name: 'Acme' })]);
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  });
});
