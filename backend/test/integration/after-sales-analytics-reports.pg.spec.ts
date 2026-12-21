import 'reflect-metadata';
import { BadRequestException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { FieldServiceJobRecord } from '../../src/modules/after-sales-service/entities/field-service-job.entity';
import { InstallationRecord } from '../../src/modules/after-sales-service/entities/installation-record.entity';
import { ReportSchedule } from '../../src/modules/after-sales-service/entities/report-schedule.entity';
import { ServiceContractRecord } from '../../src/modules/after-sales-service/entities/service-contract-record.entity';
import { ServiceFeedback } from '../../src/modules/after-sales-service/entities/service-feedback.entity';
import { ServiceInvoiceRecord } from '../../src/modules/after-sales-service/entities/service-invoice-record.entity';
import { ServiceRequestRecord } from '../../src/modules/after-sales-service/entities/service-request-record.entity';
import { Technician } from '../../src/modules/after-sales-service/entities/technician.entity';
import { WarrantyClaimRecord } from '../../src/modules/after-sales-service/entities/warranty-claim-record.entity';
import { WarrantyRecord } from '../../src/modules/after-sales-service/entities/warranty-record.entity';
import { ServiceAnalyticsService } from '../../src/modules/after-sales-service/services/service-analytics.service';
import {
  SERVICE_REPORT_TEMPLATES,
  ServiceReportsService,
} from '../../src/modules/after-sales-service/services/service-reports.service';
import { EmailService } from '../../src/modules/notifications/services/email.service';

/**
 * After-sales analytics computed from technicians, field jobs, service
 * requests and feedback, and the reports centre (template datasets, saved
 * reports that run and email). GAP-23. Set TENANT_TEST_DATABASE_URL to run it.
 */
const url = process.env.TENANT_TEST_DATABASE_URL;
const describePg = url ? describe : describe.skip;
const HOUR = 3600 * 1000;

describePg('After-sales analytics and reports on a real PostgreSQL', () => {
  let ds: DataSource;
  let analytics: ServiceAnalyticsService;
  let reports: ServiceReportsService;
  const sent: Array<{ to: string; subject: string }> = [];

  beforeAll(async () => {
    ds = new DataSource({
      type: 'postgres',
      url,
      entities: [
        Technician,
        FieldServiceJobRecord,
        ServiceRequestRecord,
        ServiceContractRecord,
        ServiceFeedback,
        ServiceInvoiceRecord,
        WarrantyRecord,
        WarrantyClaimRecord,
        InstallationRecord,
        ReportSchedule,
      ],
      synchronize: true,
      dropSchema: true,
    });
    await ds.initialize();
    analytics = new ServiceAnalyticsService(
      ds.getRepository(Technician),
      ds.getRepository(FieldServiceJobRecord),
      ds.getRepository(ServiceRequestRecord),
      ds.getRepository(ServiceContractRecord),
      ds.getRepository(ServiceFeedback),
    );
    const email = {
      sendMail: async (to: string, subject: string) => {
        sent.push({ to, subject });
        return true;
      },
    } as unknown as EmailService;
    reports = new ServiceReportsService(
      ds.getRepository(ReportSchedule),
      ds.getRepository(ServiceRequestRecord),
      ds.getRepository(ServiceInvoiceRecord),
      ds.getRepository(ServiceContractRecord),
      ds.getRepository(ServiceFeedback),
      ds.getRepository(WarrantyClaimRecord),
      ds.getRepository(InstallationRecord),
      analytics,
      email,
    );

    const now = Date.now();
    await ds.getRepository(Technician).save({
      id: 'tech-1',
      companyId: 'c1',
      technicianCode: 'TECH-001',
      technicianName: 'Asha Rao',
      phone: '9000000000',
      baseLocation: 'Pune',
      skills: ['Refrigeration'],
    } as Partial<Technician>);
    await ds.getRepository(ServiceRequestRecord).save({
      id: 'sr-1',
      companyId: 'c1',
      requestCode: 'SR-1',
      requestNumber: 'SR-2026-0001',
      requestDate: new Date(now - 10 * HOUR),
      requestType: 'breakdown',
      customerName: 'Hotel Blue',
      issueDescription: 'Cold room warm',
      issueCategory: 'Cooling',
      priority: 'high',
      status: 'closed',
      assignedTechnicianId: 'tech-1',
      acknowledgedAt: new Date(now - 8 * HOUR),
      completedAt: new Date(now - 2 * HOUR),
      closedAt: new Date(now - HOUR),
      customerRating: 4,
    } as Partial<ServiceRequestRecord>);
    await ds.getRepository(FieldServiceJobRecord).save([
      {
        id: 'job-1',
        companyId: 'c1',
        jobCode: 'FSJ-1',
        jobNumber: 'FSJ-2026-0001',
        jobType: 'repair',
        serviceRequestId: 'sr-1',
        customerName: 'Hotel Blue',
        serviceAddress: 'MG Road',
        city: 'Pune',
        technicianId: 'tech-1',
        technicianName: 'Asha Rao',
        scheduledDate: new Date(now - 5 * HOUR),
        actualStartTime: new Date(now - 4 * HOUR),
        actualEndTime: new Date(now - 3 * HOUR),
        status: 'completed',
        firstTimeFix: true,
        customerRating: 5,
        totalCost: '1500.00',
        partsUsed: [{ description: 'Thermostat', quantity: 1, unitPrice: 800 }],
      },
      {
        id: 'job-2',
        companyId: 'c1',
        jobCode: 'FSJ-2',
        jobNumber: 'FSJ-2026-0002',
        jobType: 'maintenance',
        customerName: 'Cafe Green',
        serviceAddress: 'FC Road',
        technicianId: 'tech-1',
        technicianName: 'Asha Rao',
        scheduledDate: new Date(now + 24 * HOUR),
        status: 'assigned',
      },
    ] as Partial<FieldServiceJobRecord>[]);
    await ds.getRepository(ServiceFeedback).save([
      {
        companyId: 'c1',
        feedbackType: 'nps',
        reference: 'NPS-0001',
        customerName: 'Hotel Blue',
        score: 10,
      },
      {
        companyId: 'c1',
        feedbackType: 'nps',
        reference: 'NPS-0002',
        customerName: 'Cafe Green',
        score: 5,
      },
    ] as Partial<ServiceFeedback>[]);
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  it('scores technicians and lists first-time-fix records from field jobs', async () => {
    const [t] = await analytics.getTechnicians();
    expect(t).toMatchObject({
      name: 'Asha Rao',
      region: 'Pune',
      totalServices: 1,
      assignedJobs: 2,
      ftfCount: 1,
      avgResolutionTime: 60,
      completionRate: 50,
      rating: 5,
      slaCompliance: 100,
      status: 'active',
    });

    const ftf = await analytics.getFtfRecords();
    expect(ftf).toHaveLength(1);
    expect(ftf[0]).toMatchObject({
      serviceId: 'SR-2026-0001',
      issueType: 'Cooling',
      ftfStatus: true,
      resolutionTime: 60,
      partsUsed: ['Thermostat'],
    });
  });

  it('builds the dashboard from the month buckets', async () => {
    const d = await analytics.getDashboard(3);
    expect(d.slaPerformance).toHaveLength(3);
    const thisMonth = d.slaPerformance[2];
    expect(thisMonth).toMatchObject({
      requests: 1,
      responseTimeSLA: 100,
      resolutionTimeSLA: 100,
      avgResponseTime: 2,
    });
    expect(d.serviceTypes.map((s) => s.type).sort()).toEqual(['Maintenance', 'Repair']);
    expect(d.satisfaction[2]).toMatchObject({
      npsResponses: 2,
      npsScore: 0,
      csatScore: 4,
      responseRate: 100,
    });
    expect(d.engineers[0]).toMatchObject({ engineerName: 'Asha Rao', completedJobs: 1 });
  });

  it('builds every report template and rejects unknown ones', async () => {
    const { from, to } = reports.period(undefined, undefined);
    for (const t of SERVICE_REPORT_TEMPLATES) {
      const def = await reports.build(t.key, from, to);
      expect(def.title).toBe(t.name);
      expect(Array.isArray(def.rows)).toBe(true);
    }
    const sla = await reports.build('sla', from, to);
    expect(sla.rows).toHaveLength(1);
    expect(sla.summary).toMatchObject({ 'Requests raised': 1, 'Response SLA met': '100.0%' });
    await expect(reports.build('nope', from, to)).rejects.toBeInstanceOf(BadRequestException);

    const csv = await reports.render('sla', from, to, 'csv');
    expect(csv.buffer.toString('utf8')).toContain('SR-2026-0001');
    const xlsx = await reports.render('engineers', from, to, 'excel');
    expect(xlsx.buffer.length).toBeGreaterThan(100);
  });

  it('saves, runs, duplicates and deletes a scheduled report', async () => {
    const s = await reports.create(
      {
        name: 'Weekly SLA',
        template: 'sla',
        frequency: 'weekly',
        format: 'csv',
        recipients: ['ops@example.com'],
      },
      'manager',
    );
    expect(s.nextRunAt).toBeInstanceOf(Date);

    const ran = await reports.run(s.id);
    expect(ran.emailed).toBe(1);
    expect(ran.lastRowCount).toBe(1);
    expect(sent).toEqual([{ to: 'ops@example.com', subject: 'After-sales report: Weekly SLA' }]);
    expect(ran.nextRunAt!.getTime()).toBeGreaterThan(Date.now() + 6 * 24 * HOUR);

    const copy = await reports.duplicate(s.id, 'manager');
    expect(copy).toMatchObject({ name: 'Weekly SLA (copy)', isActive: false, template: 'sla' });

    const dl = await reports.download(s.id);
    expect(dl.format).toBe('csv');

    await reports.remove(copy.id);
    expect((await reports.list()).map((r) => r.id)).toEqual([s.id]);
  });
});
