import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { TenantContext, companyOr } from '../../common/tenancy/tenant-context';
import { PrismaService } from '../prisma/prisma.service';
import { nextDocumentNumberPrisma } from '../../common/numbering';

const DEFAULT_COMPANY = 'default-company-id';

@Injectable()
export class ComplianceService {
  constructor(private readonly prisma: PrismaService) {}

  // ===========================
  // DATA-SUBJECT REQUESTS (GDPR)
  // ===========================
  async findAllDataRequests(companyId?: string) {
    return this.prisma.complianceDataRequest.findMany({
      where: { company_id: companyOr(companyId, DEFAULT_COMPANY) },
      orderBy: { created_at: 'desc' },
    });
  }

  async dataRequestSummary(companyId?: string) {
    const rows = await this.findAllDataRequests(companyId);
    const byStatus: Record<string, number> = {};
    for (const r of rows) {
      const key = r.status || 'unknown';
      byStatus[key] = (byStatus[key] || 0) + 1;
    }
    return {
      total: rows.length,
      pending: byStatus['pending'] || 0,
      processing: byStatus['processing'] || 0,
      completed: byStatus['completed'] || 0,
      byStatus,
    };
  }

  async findDataRequestById(id: string) {
    const row = await this.prisma.complianceDataRequest.findUnique({ where: { id } });
    if (!row) throw new NotFoundException(`Data request ${id} not found`);
    return row;
  }

  async createDataRequest(data: {
    reference?: string;
    subjectName: string;
    subjectEmail?: string;
    requestType?: string;
    status?: string;
    receivedAt?: string;
    deadlineAt?: string;
    notes?: string;
    companyId?: string;
  }) {
    const companyId = companyOr(data.companyId, DEFAULT_COMPANY);
    const reference =
      data.reference ||
      (await nextDocumentNumberPrisma(this.prisma, 'ComplianceDataRequest', 'reference', {
        companyId,
        format: (next) => `DSR-${new Date().getFullYear()}-${String(next).padStart(5, '0')}`,
      }));
    return this.prisma.complianceDataRequest.create({
      data: {
        company_id: companyId,
        reference,
        subject_name: data.subjectName,
        subject_email: data.subjectEmail,
        request_type: data.requestType || 'data_export',
        status: data.status || 'pending',
        received_at: data.receivedAt ? new Date(data.receivedAt) : new Date(),
        deadline_at: data.deadlineAt ? new Date(data.deadlineAt) : undefined,
        notes: data.notes,
      },
    });
  }

  async updateDataRequest(
    id: string,
    data: {
      subjectName?: string;
      subjectEmail?: string;
      requestType?: string;
      status?: string;
      deadlineAt?: string;
      completedAt?: string;
      notes?: string;
    },
  ) {
    await this.findDataRequestById(id);
    return this.prisma.complianceDataRequest.update({
      where: { id },
      data: {
        subject_name: data.subjectName,
        subject_email: data.subjectEmail,
        request_type: data.requestType,
        status: data.status,
        deadline_at: data.deadlineAt ? new Date(data.deadlineAt) : undefined,
        completed_at: data.completedAt ? new Date(data.completedAt) : undefined,
        notes: data.notes,
      },
    });
  }

  async deleteDataRequest(id: string) {
    await this.findDataRequestById(id);
    return this.prisma.complianceDataRequest.delete({ where: { id } });
  }

  // ===========================
  // REGULATORY REPORTS
  // ===========================
  async findAllReports(companyId?: string, reportType?: string) {
    return this.prisma.complianceRegReport.findMany({
      where: {
        company_id: companyOr(companyId, DEFAULT_COMPANY),
        ...(reportType ? { report_type: reportType } : {}),
      },
      orderBy: { report_date: 'desc' },
    });
  }

  async findReportById(id: string) {
    const row = await this.prisma.complianceRegReport.findUnique({ where: { id } });
    if (!row) throw new NotFoundException(`Report ${id} not found`);
    return row;
  }

  async createReport(data: {
    name: string;
    reportType?: string;
    status?: string;
    reportDate?: string;
    fileSize?: string;
    fileUrl?: string;
    generatedBy?: string;
    notes?: string;
    companyId?: string;
  }) {
    return this.prisma.complianceRegReport.create({
      data: {
        company_id: companyOr(data.companyId, DEFAULT_COMPANY),
        name: data.name,
        report_type: data.reportType || 'Internal',
        status: data.status || 'Scheduled',
        report_date: data.reportDate ? new Date(data.reportDate) : new Date(),
        file_size: data.fileSize,
        file_url: data.fileUrl,
        generated_by: data.generatedBy,
        notes: data.notes,
      },
    });
  }

  async updateReport(
    id: string,
    data: {
      name?: string;
      reportType?: string;
      status?: string;
      reportDate?: string;
      fileSize?: string;
      fileUrl?: string;
      notes?: string;
    },
  ) {
    await this.findReportById(id);
    return this.prisma.complianceRegReport.update({
      where: { id },
      data: {
        name: data.name,
        report_type: data.reportType,
        status: data.status,
        report_date: data.reportDate ? new Date(data.reportDate) : undefined,
        file_size: data.fileSize,
        file_url: data.fileUrl,
        notes: data.notes,
      },
    });
  }

  async deleteReport(id: string) {
    await this.findReportById(id);
    return this.prisma.complianceRegReport.delete({ where: { id } });
  }

  /**
   * Generate a regulatory report from the company's own records and keep the
   * snapshot with the report (notes, as JSON) so it can be downloaded later.
   * GDPR: data-subject requests by status and type, overdue ones listed.
   * Internal: the same register plus the reports filed so far.
   */
  async generateReport(reportType: string, name?: string) {
    const type = (reportType || '').trim();
    if (!['GDPR', 'Internal'].includes(type)) {
      throw new BadRequestException('Reports can be generated for GDPR or Internal');
    }
    const companyId = companyOr(undefined, DEFAULT_COMPANY);
    const requests = await this.prisma.complianceDataRequest.findMany({
      where: { company_id: companyId },
      orderBy: { created_at: 'desc' },
    });
    const count = (key: (r: (typeof requests)[number]) => string) =>
      requests.reduce<Record<string, number>>((acc, r) => {
        const k = key(r) || 'unknown';
        acc[k] = (acc[k] || 0) + 1;
        return acc;
      }, {});
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const overdue = requests
      .filter((r) => r.status !== 'completed' && r.deadline_at && new Date(r.deadline_at) < today)
      .map((r) => ({
        reference: r.reference,
        subject: r.subject_name,
        type: r.request_type,
        status: r.status,
        deadline: r.deadline_at ? new Date(r.deadline_at).toISOString().slice(0, 10) : null,
      }));
    const snapshot: Record<string, unknown> = {
      generatedAt: new Date().toISOString(),
      reportType: type,
      dataSubjectRequests: {
        total: requests.length,
        byStatus: count((r) => r.status),
        byType: count((r) => r.request_type),
        overdueCount: overdue.length,
      },
      overdueRequests: overdue,
    };
    if (type === 'Internal') {
      const reports = await this.prisma.complianceRegReport.findMany({
        where: { company_id: companyId },
      });
      snapshot.reportsOnFile = reports.reduce<Record<string, number>>((acc, r) => {
        acc[r.report_type] = (acc[r.report_type] || 0) + 1;
        return acc;
      }, {});
    }
    const json = JSON.stringify(snapshot);
    const actor = TenantContext.current();
    return this.prisma.complianceRegReport.create({
      data: {
        company_id: companyId,
        name: name?.trim() || `${type} compliance report ${today.toISOString().slice(0, 10)}`,
        report_type: type,
        status: 'Generated',
        report_date: new Date(),
        file_size: `${(Buffer.byteLength(json) / 1024).toFixed(1)} KB`,
        generated_by: actor?.username ?? actor?.userId ?? 'system',
        notes: json,
      },
    });
  }
}
