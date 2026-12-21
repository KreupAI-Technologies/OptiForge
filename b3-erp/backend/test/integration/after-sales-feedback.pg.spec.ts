import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { ServiceFeedback } from '../../src/modules/after-sales-service/entities/service-feedback.entity';
import { ServiceRequestRecord } from '../../src/modules/after-sales-service/entities/service-request-record.entity';
import { ServiceFeedbackService } from '../../src/modules/after-sales-service/services/service-feedback.service';
import { CrmCustomer } from '../../src/modules/crm/entities/crm-customer.entity';

/**
 * GAP-23 After-sales feedback: complaints run their handling workflow,
 * ratings (recorded and from closed service requests), NPS and surveys are
 * stored in as_service_feedback, and another company sees none of it.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'after_sales_feedback_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(companyId: string, username: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId, userId: username, username, isSystemAdmin: false }, fn);
const desk = <T>(fn: () => Promise<T>) => as(A, 'qa', fn);

describePg('After-sales customer feedback', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let svc: ServiceFeedbackService;
  let customerId: string;
  const url = () => {
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    return u.toString();
  };

  beforeAll(async () => {
    admin = new DataSource({ type: 'postgres', url: baseUrl });
    await admin.initialize();
    await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${DB}`);
    installTenantQueryFilter();
    ds = new DataSource({
      type: 'postgres',
      url: url(),
      entities: [ENTITIES_GLOB],
      migrations: [MIGRATIONS_GLOB],
      migrationsTableName: MIGRATIONS_TABLE,
      subscribers: [TenantSubscriber],
      extra: { max: 8 },
    });
    await ds.initialize();
    await ds.runMigrations({ transaction: 'each' });
    await ds.query(
      `INSERT INTO core_companies (id, name, "taxId") VALUES ($1, 'A', $2), ($3, 'B', $4)`,
      [A, A, B, B],
    );
    svc = new ServiceFeedbackService(
      ds.getRepository(ServiceFeedback),
      ds.getRepository(CrmCustomer),
      ds.getRepository(ServiceRequestRecord),
    );
    const c = await desk(() =>
      ds
        .getRepository(CrmCustomer)
        .save(
          ds
            .getRepository(CrmCustomer)
            .create({ customerName: 'Harbour Grill', phone: '98450 00000' }),
        ),
    );
    customerId = c.id;
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('runs a complaint through acknowledgement, resolution, closure and reopening', async () => {
    await expect(desk(() => svc.createComplaint({ subject: 'Late visit' }))).rejects.toThrow(
      /customer/,
    );
    const c = await desk(() =>
      svc.createComplaint({
        subject: 'Technician came late',
        customerId,
        priority: 'high',
        category: 'Scheduling',
      }),
    );
    expect(c).toMatchObject({
      reference: 'CMP-0001',
      status: 'open',
      customerName: 'Harbour Grill',
      phone: '98450 00000',
    });
    await expect(desk(() => svc.resolveComplaint(c.id, 'Apologised'))).rejects.toThrow(
      /Cannot resolve a complaint that is open/,
    );
    await desk(() => svc.acknowledge(c.id));
    await desk(() => svc.assignComplaint(c.id, 'Priya'));
    await desk(() => svc.startComplaint(c.id));
    const resolved = await desk(() => svc.resolveComplaint(c.id, 'Rescheduled with a fixed slot'));
    expect(resolved).toMatchObject({
      status: 'resolved',
      assignedTo: 'Priya',
      resolution: 'Rescheduled with a fixed slot',
    });
    expect(resolved.responseHours).not.toBeNull();
    await desk(() => svc.closeComplaint(c.id));
    const reopened = await desk(() => svc.reopenComplaint(c.id, 'Happened again'));
    expect(reopened).toMatchObject({ status: 'in_progress', reopenCount: 1 });
    expect(reopened.history.map((h: any) => h.action)).toEqual([
      'raised',
      'acknowledged',
      'assigned',
      'investigating',
      'resolved',
      'closed',
      'reopened',
    ]);
    expect(await as(B, 'other', () => svc.getComplaints())).toHaveLength(0);
  });

  it('collects ratings (including closed service requests), NPS and survey responses', async () => {
    const sr: ServiceRequestRecord = await desk(() =>
      ds.getRepository(ServiceRequestRecord).save(
        ds.getRepository(ServiceRequestRecord).create({
          requestNumber: 'SR-9001',
          requestCode: 'SR-9001',
          subject: 'Fryer',
          issueDescription: 'No heat',
          customerName: 'Cafe Uno',
          requestType: 'repair',
          priority: 'medium',
          status: 'closed',
          customerRating: 4,
          customerFeedback: 'Good',
          assignedTechnician: 'Ravi',
          closedAt: new Date(),
        } as any) as unknown as ServiceRequestRecord,
      ),
    );
    await expect(desk(() => svc.createRating({ score: 6, customerId }))).rejects.toThrow(/1 to 5/);
    const r = await desk(() => svc.createRating({ score: 5, customerId, comment: 'Great' }));
    expect(r).toMatchObject({
      source: 'feedback',
      reference: 'RAT-0001',
      score: 5,
      customerName: 'Harbour Grill',
    });
    const ratings = await desk(() => svc.getRatings());
    expect(ratings.map((x) => x.reference).sort()).toEqual(['RAT-0001', 'SR-9001']);
    expect(ratings.find((x) => x.reference === 'SR-9001')).toMatchObject({
      score: 4,
      technician: 'Ravi',
      source: 'service_request',
    });
    // rating the same request directly replaces the derived one
    await desk(() => svc.createRating({ score: 3, serviceRequestId: sr.id }));
    expect(
      (await desk(() => svc.getRatings())).filter((x) => x.serviceRequestId === sr.id),
    ).toHaveLength(1);

    for (const score of [10, 9, 7, 3])
      await desk(() => svc.createNps({ score, customerName: 'Walk-in' }));
    const nps = await desk(() => svc.getNps());
    expect(nps.summary).toMatchObject({
      responses: 4,
      promoters: 2,
      passives: 1,
      detractors: 1,
      nps: 25,
    });

    await expect(
      desk(() => svc.createSurvey({ title: 'Post visit', questions: [' '] })),
    ).rejects.toThrow(/question/);
    const s = await desk(() =>
      svc.createSurvey({
        title: 'Post visit',
        questions: ['Was the technician on time?', 'Was the fault fixed?'],
      }),
    );
    expect(s).toMatchObject({ reference: 'SUR-0001', status: 'draft', responses: 0 });
    await expect(
      desk(() => svc.recordSurveyResponse(s.id, { score: 4, customerName: 'X' })),
    ).rejects.toThrow(/active/);
    await desk(() => svc.activateSurvey(s.id));
    await desk(() =>
      svc.recordSurveyResponse(s.id, { score: 4, customerId, answers: ['Yes', 'Yes'] }),
    );
    const done = await desk(() =>
      svc.recordSurveyResponse(s.id, { score: 2, customerName: 'Cafe Uno', answers: ['No'] }),
    );
    expect(done).toMatchObject({ responses: 2, averageScore: 3 });
    expect(done.responseList[0].answers.length).toBeGreaterThan(0);
    await expect(desk(() => svc.updateSurvey(s.id, { questions: ['New'] }))).rejects.toThrow(
      /draft/,
    );
    expect((await desk(() => svc.closeSurvey(s.id))).status).toBe('closed');

    expect(await desk(() => svc.summary())).toMatchObject({ openComplaints: 1, nps: 25 });
    expect(await as(B, 'other', () => svc.getSurveys())).toHaveLength(0);
    expect((await as(B, 'other', () => svc.getNps())).summary.responses).toBe(0);
  });
});
