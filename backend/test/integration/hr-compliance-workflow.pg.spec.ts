import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { ComplianceAudit } from '../../src/modules/hr/entities/compliance-audit.entity';
import { ComplianceLicense } from '../../src/modules/hr/entities/compliance-license.entity';
import { ComplianceRegister } from '../../src/modules/hr/entities/compliance-register.entity';
import { ComplianceReturn } from '../../src/modules/hr/entities/compliance-return.entity';
import { DisciplinaryAction } from '../../src/modules/hr/entities/disciplinary-action.entity';
import { HrGrievance } from '../../src/modules/hr/entities/hr-grievance.entity';
import { PolicyViolation } from '../../src/modules/hr/entities/policy-violation.entity';
import { ComplianceWorkflowService } from '../../src/modules/hr/compliance/compliance-workflow.service';

/**
 * GAP-23 HR compliance: file statutory returns (late detection), licence
 * renewal, violation -> disciplinary action, grievance lifecycle with SLA,
 * register / audit completion, derived alerts; company isolation.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'hr_compliance_workflow_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(fn: () => Promise<T>, companyId = A) =>
  TenantContext.run({ companyId, userId: 'it', username: 'it', isSystemAdmin: false }, fn);
const iso = (days: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

describePg('HR compliance workflow', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let svc: ComplianceWorkflowService;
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
      `INSERT INTO core_companies (id, name, "taxId") VALUES ($1, 'Company A', $2), ($3, 'Company B', $4)`,
      [A, A, B, B],
    );
    svc = new ComplianceWorkflowService(
      ds.getRepository(ComplianceReturn),
      ds.getRepository(ComplianceLicense),
      ds.getRepository(PolicyViolation),
      ds.getRepository(HrGrievance),
      ds.getRepository(ComplianceAudit),
      ds.getRepository(ComplianceRegister),
      ds,
    );
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('files returns, renews licences and raises alerts', async () => {
    const returns = ds.getRepository(ComplianceReturn);
    const onTime = (await as(() =>
      returns.save(
        returns.create({
          companyId: A,
          returnType: 'pf',
          returnPeriod: 'Nov 2026',
          dueDate: iso(10),
          status: 'pending',
        } as any),
      ),
    )) as unknown as ComplianceReturn;
    const late = (await as(() =>
      returns.save(
        returns.create({
          companyId: A,
          returnType: 'esi',
          returnPeriod: 'Oct 2026',
          dueDate: iso(-5),
          status: 'pending',
        } as any),
      ),
    )) as unknown as ComplianceReturn;

    let alerts = await as(() => svc.alerts());
    expect(alerts.filter((a) => a.kind === 'return').map((a) => a.severity)).toEqual([
      'critical',
      'medium',
    ]);

    await expect(as(() => svc.fileReturn(onTime.id, { filingDate: iso(0) }))).rejects.toThrow(
      /challan/,
    );
    await expect(
      as(() => svc.fileReturn(onTime.id, { filingDate: iso(1), challanNumber: 'C1' })),
    ).rejects.toThrow(/future/);
    expect(
      (
        await as(() =>
          svc.fileReturn(onTime.id, { filingDate: iso(0), challanNumber: 'C1', totalPaid: 1200 }),
        )
      ).status,
    ).toBe('filed');
    expect(
      (
        await as(() =>
          svc.fileReturn(late.id, { filingDate: iso(0), acknowledgmentNumber: 'ACK9' }),
        )
      ).status,
    ).toBe('filed_late');
    await expect(
      as(() => svc.fileReturn(late.id, { filingDate: iso(0), challanNumber: 'x' })),
    ).rejects.toThrow(/already filed/);
    // another company cannot see it
    await expect(
      as(() => svc.fileReturn(onTime.id, { filingDate: iso(0), challanNumber: 'x' }), B),
    ).rejects.toThrow(/not found/);

    const lics = ds.getRepository(ComplianceLicense);
    const lic = (await as(() =>
      lics.save(
        lics.create({
          companyId: A,
          name: 'Factory licence',
          expiryDate: iso(20),
          status: 'active',
        } as any),
      ),
    )) as unknown as ComplianceLicense;
    alerts = await as(() => svc.alerts());
    expect(alerts.some((a) => a.kind === 'licence' && a.recordId === lic.id)).toBe(true);
    await expect(
      as(() => svc.completeRenewal(lic.id, { newExpiryDate: iso(400) })),
    ).rejects.toThrow(/Start the renewal/);
    await expect(
      as(() => svc.startRenewal(lic.id, { submissionDeadline: iso(30) })),
    ).rejects.toThrow(/expires/);
    expect(
      (
        await as(() =>
          svc.startRenewal(lic.id, { applicationNumber: 'APP-1', submissionDeadline: iso(5) }),
        )
      ).status,
    ).toBe('renewal_in_progress');
    await expect(as(() => svc.startRenewal(lic.id, {}))).rejects.toThrow(/already in progress/);
    await expect(as(() => svc.completeRenewal(lic.id, { newExpiryDate: iso(10) }))).rejects.toThrow(
      /after/,
    );
    const renewed = await as(() => svc.completeRenewal(lic.id, { newExpiryDate: iso(385) }));
    expect([renewed.status, String(renewed.expiryDate).slice(0, 10)]).toEqual(['active', iso(385)]);
    alerts = await as(() => svc.alerts());
    expect(alerts.some((a) => a.kind === 'licence')).toBe(false);
    expect(alerts.some((a) => a.kind === 'return')).toBe(false);
    expect(await as(() => svc.alerts(), B)).toEqual([]);
  });

  it('turns a violation into a disciplinary action and runs grievances, registers and audits', async () => {
    const vio = ds.getRepository(PolicyViolation);
    const v = (await as(() =>
      vio.save(
        vio.create({
          companyId: A,
          employeeId: 'E1',
          employeeName: 'Ravi K',
          policyName: 'Safety',
          severity: 'major',
          status: 'open',
          description: 'No PPE',
        } as any),
      ),
    )) as unknown as PolicyViolation;
    await expect(
      as(() =>
        svc.violationAction(v.id, { actionType: 'suspension', justification: 'Repeat' } as any),
      ),
    ).rejects.toThrow(/start and end/);
    const { violation, action } = await as(() =>
      svc.violationAction(v.id, {
        actionType: 'suspension',
        justification: 'Repeat offence',
        suspensionStartDate: iso(1),
        suspensionEndDate: iso(3),
      } as any),
    );
    expect([
      violation.status,
      action.actionType,
      action.suspensionDuration,
      action.employeeName,
      action.companyId,
    ]).toEqual(['action_taken', 'suspension', '3 days', 'Ravi K', A]);
    await expect(
      as(() => svc.violationAction(v.id, { actionType: 'warning', justification: 'x' } as any)),
    ).rejects.toThrow(/action_taken/);
    expect(await as(() => ds.getRepository(DisciplinaryAction).count())).toBe(1);
    const v2 = (await as(() =>
      vio.save(vio.create({ companyId: A, employeeName: 'Neha', status: 'open' } as any)),
    )) as unknown as PolicyViolation;
    await expect(as(() => svc.dismissViolation(v2.id, ' '))).rejects.toThrow(/why/);
    expect((await as(() => svc.dismissViolation(v2.id, 'Not substantiated'))).status).toBe(
      'dismissed',
    );

    const g = await as(() =>
      svc.fileGrievance({
        employeeName: 'Neha',
        category: 'workload',
        description: 'Overtime',
        priority: 'critical',
      } as any),
    );
    expect(g.caseNumber).toMatch(/^GRV-\d{4}-\d{5}$/);
    expect([g.status, g.targetResolutionDate, g.companyId]).toEqual(['filed', iso(3), A]);
    const anon = await as(() =>
      svc.fileGrievance({
        employeeName: 'Raj',
        category: 'conduct',
        description: 'x',
        priority: 'low',
        isAnonymous: true,
      } as any),
    );
    expect([anon.employeeName, anon.confidential]).toEqual(['Anonymous', true]);
    await expect(as(() => svc.resolveGrievance(g.id, 'done'))).rejects.toThrow(/acknowledge/);
    await as(() => svc.acknowledgeGrievance(g.id, 'HR Lead'));
    const resolved = await as(() => svc.resolveGrievance(g.id, 'Rota rebalanced'));
    expect([resolved.status, resolved.actualResolutionDate]).toEqual(['resolved', iso(0)]);

    const regs = ds.getRepository(ComplianceRegister);
    const reg = (await as(() =>
      regs.save(
        regs.create({
          companyId: A,
          registerName: 'Muster roll',
          frequency: 'monthly',
          nextDue: iso(-2),
          status: 'overdue',
        } as any),
      ),
    )) as unknown as ComplianceRegister;
    expect((await as(() => svc.alerts())).some((a) => a.kind === 'register')).toBe(true);
    await expect(as(() => svc.completeRegister(reg.id, iso(1)))).rejects.toThrow(/future/);
    const done = await as(() => svc.completeRegister(reg.id, iso(0)));
    expect([done.status, String(done.nextDue).slice(0, 10)]).toEqual(['compliant', iso(30)]);

    const auds = ds.getRepository(ComplianceAudit);
    const aud = (await as(() =>
      auds.save(
        auds.create({
          companyId: A,
          title: 'PF audit',
          scheduledDate: iso(-3),
          status: 'scheduled',
        } as any),
      ),
    )) as unknown as ComplianceAudit;
    expect((await as(() => svc.alerts())).some((a) => a.kind === 'audit')).toBe(true);
    await expect(
      as(() =>
        svc.completeAudit(aud.id, { findings: 1, criticalFindings: 2, complianceScore: 90 }),
      ),
    ).rejects.toThrow(/exceed/);
    const c = await as(() =>
      svc.completeAudit(aud.id, {
        findings: 3,
        criticalFindings: 1,
        complianceScore: 88,
        nextAuditDue: iso(180),
      }),
    );
    expect([c.status, c.findings]).toEqual(['completed', 3]);
    await expect(
      as(() => svc.completeAudit(aud.id, { findings: 0, criticalFindings: 0, complianceScore: 1 })),
    ).rejects.toThrow(/already/);
    expect((await as(() => svc.alerts())).filter((a) => a.kind !== 'grievance')).toEqual([]);
  });
});
