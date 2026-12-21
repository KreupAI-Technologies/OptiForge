import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { PayrollTaxRecord } from '../entities/payroll-tax-record.entity';
import { Employee } from '../entities/employee.entity';
import { Company } from '../../core/entities/company.entity';
import { companyOr, TenantContext } from '../../../common/tenancy/tenant-context';
import { EmailService } from '../../notifications/services/email.service';
import { FORM16_READY, form16Certificate, renderForm16Pdf } from './form16-document';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const escapeHtml = (v: string) =>
  v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Investment declarations feed payroll TDS once approved, so they change only
 * through the declaration workflow (PayrollTaxDeclarationService), never
 * through these generic record endpoints.
 */
const DECLARATIONS = 'declarations';
const workflowOnly = () =>
  new BadRequestException(
    'Investment declarations change through the declaration workflow (save, submit, verify, approve)',
  );

@Injectable()
export class PayrollTaxRecordService {
  constructor(
    @InjectRepository(PayrollTaxRecord)
    private readonly repo: Repository<PayrollTaxRecord>,
    private readonly email: EmailService,
  ) {}

  async findAll(filters?: {
    companyId?: string;
    category?: string;
    status?: string;
    financialYear?: string;
    search?: string;
  }): Promise<PayrollTaxRecord[]> {
    const qb = this.repo
      .createQueryBuilder('row')
      .where('row.companyId = :companyId', {
        companyId: companyOr(filters?.companyId, 'company-1'),
      })
      .orderBy('row.createdAt', 'DESC');

    if (filters?.category) {
      qb.andWhere('row.category = :category', { category: filters.category });
    }
    if (filters?.status) {
      qb.andWhere('row.status = :status', { status: filters.status });
    }
    if (filters?.financialYear) {
      qb.andWhere('row.financialYear = :fy', { fy: filters.financialYear });
    }
    if (filters?.search) {
      qb.andWhere(
        '(LOWER(row.employeeName) LIKE :search OR LOWER(row.employeeCode) LIKE :search)',
        { search: `%${filters.search.toLowerCase()}%` },
      );
    }
    return qb.getMany();
  }

  async findOne(id: string): Promise<PayrollTaxRecord> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity) throw new NotFoundException(`Tax record ${id} not found`);
    return entity;
  }

  async create(
    data: Partial<PayrollTaxRecord> & { companyId?: string },
  ): Promise<PayrollTaxRecord> {
    if (data?.category === DECLARATIONS) throw workflowOnly();
    const entity = this.repo.create({
      ...data,
      companyId: companyOr(data.companyId, 'company-1'),
    });
    return this.repo.save(entity);
  }

  async update(id: string, data: Partial<PayrollTaxRecord>): Promise<PayrollTaxRecord> {
    const entity = await this.findOne(id);
    if (entity.category === DECLARATIONS || data?.category === DECLARATIONS) throw workflowOnly();
    Object.assign(entity, data);
    return this.repo.save(entity);
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    if (entity.category === DECLARATIONS && !['draft', 'rejected'].includes(entity.status))
      throw workflowOnly();
    await this.repo.remove(entity);
  }

  // ---------------------------------------------------------------- Form 16
  /** Part B certificates for the given Form 16 records, one page each. */
  async form16Pdf(ids: string[]): Promise<{ buffer: Buffer; fileBase: string }> {
    const wanted = [...new Set(ids.filter((id) => UUID.test(id)))];
    const records = wanted.length
      ? await this.repo.find({ where: { id: In(wanted), category: 'form16' } })
      : [];
    if (!records.length || records.length !== wanted.length || wanted.length !== ids.length) {
      throw new NotFoundException('Form 16 record not found.');
    }
    const buffer = await this.renderRecords(records);
    const one = records[0];
    const fileBase =
      records.length === 1
        ? `Form16_${(one.employeeCode || one.employeeId || one.id).replace(/[^A-Za-z0-9-]/g, '')}_${(one.financialYear || '').replace(/[^0-9-]/g, '')}`
        : `Form16_${records.length}_certificates`;
    return { buffer, fileBase };
  }

  /** Every generated or issued Form 16 of a financial year in one PDF. */
  async form16Bundle(
    financialYear?: string,
  ): Promise<{ buffer: Buffer; fileBase: string; count: number }> {
    const where: Record<string, unknown> = { category: 'form16', status: In(FORM16_READY) };
    if (financialYear) where.financialYear = financialYear;
    const records = await this.repo.find({ where, order: { employeeName: 'ASC' } });
    if (!records.length) throw new BadRequestException('No generated Form 16 to download.');
    const buffer = await this.renderRecords(records);
    return {
      buffer,
      count: records.length,
      fileBase: `Form16_${(financialYear || 'all').replace(/[^0-9A-Za-z-]/g, '')}_${records.length}`,
    };
  }

  /**
   * Mails the Part B PDF to the employee (company e-mail, else personal) or to
   * the address given; a generated certificate becomes issued by e-mail.
   */
  async emailForm16(
    id: string,
    to?: string,
    message?: string,
  ): Promise<{ sentTo: string; status: string }> {
    const record = UUID.test(id)
      ? await this.repo.findOne({ where: { id, category: 'form16' } })
      : null;
    if (!record) throw new NotFoundException('Form 16 record not found.');
    const employee = await this.employeeOf(record);
    const address = (to || employee?.companyEmail || employee?.personalEmail || '').trim();
    if (!EMAIL.test(address))
      throw new BadRequestException('No valid e-mail address for this employee: enter one.');
    const buffer = await this.renderRecords([record]);
    const fy = record.financialYear || '';
    const sent = await this.email.sendMail(
      address,
      `Form 16 for FY ${fy}`,
      message?.trim()
        ? message
            .trim()
            .split(/\n{2,}/)
            .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
            .join('')
        : `<p>Dear ${escapeHtml(record.employeeName || 'employee')},</p><p>Please find attached your Form 16 (Part B) for financial year ${escapeHtml(fy)}.</p>`,
      message?.trim() || undefined,
      [
        {
          filename: `Form16_${fy.replace(/[^0-9-]/g, '') || 'FY'}.pdf`,
          content: buffer,
          contentType: 'application/pdf',
        },
      ],
    );
    if (!sent)
      throw new BadGatewayException(
        'The e-mail could not be sent. Check the mail server settings.',
      );
    if (record.status === 'generated') {
      record.status = 'issued';
      record.details = {
        ...(record.details ?? {}),
        status: 'issued',
        issuedDate: new Date().toISOString().slice(0, 10),
        issueMethod: 'email',
        issuedTo: address,
        issuedBy: TenantContext.current()?.username ?? null,
      };
      await this.repo.save(record);
    }
    return { sentTo: address, status: record.status };
  }

  private async renderRecords(records: PayrollTaxRecord[]): Promise<Buffer> {
    const companyId = TenantContext.companyId() ?? records[0]?.companyId;
    const company =
      companyId && UUID.test(companyId)
        ? await this.repo.manager.getRepository(Company).findOne({ where: { id: companyId } })
        : null;
    const certs = [];
    for (const r of records) {
      certs.push(
        form16Certificate(
          r,
          { name: company?.name, address: company?.address },
          await this.employeeOf(r),
        ),
      );
    }
    return renderForm16Pdf(certs);
  }

  private async employeeOf(record: PayrollTaxRecord): Promise<Employee | null> {
    const repo = this.repo.manager.getRepository(Employee);
    if (record.employeeId && UUID.test(record.employeeId)) {
      const byId = await repo.findOne({ where: { id: record.employeeId } });
      if (byId) return byId;
    }
    const code = record.employeeCode || record.employeeId;
    return code ? repo.findOne({ where: { employeeCode: code } }) : null;
  }
}
