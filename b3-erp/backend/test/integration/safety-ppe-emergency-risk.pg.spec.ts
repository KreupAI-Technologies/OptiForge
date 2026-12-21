import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { SafetyPpe } from '../../src/modules/hr/entities/safety-ppe.entity';
import { SafetyPpeService } from '../../src/modules/hr/services/safety-ppe.service';
import { SafetyDrill } from '../../src/modules/hr/entities/safety-drill.entity';
import { SafetyDrillService } from '../../src/modules/hr/services/safety-drill.service';
import { SafetyHazard } from '../../src/modules/hr/entities/safety-hazard.entity';
import { SafetyHazardService } from '../../src/modules/hr/services/safety-hazard.service';

/**
 * GAP-23 safety: PPE store and issue register (stock moves with every issue,
 * return, loss and replacement), emergency drills and plans, and hazard
 * identification / risk assessment through to closure.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'safety_ppe_emergency_risk_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const as = <T>(username: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId: A, userId: username, username, isSystemAdmin: false }, fn);

describePg('Safety PPE, emergency and risk workflows', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let ppe: SafetyPpeService;
  let drills: SafetyDrillService;
  let hazards: SafetyHazardService;

  beforeAll(async () => {
    admin = new DataSource({ type: 'postgres', url: baseUrl });
    await admin.initialize();
    await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${DB}`);
    installTenantQueryFilter();
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    ds = new DataSource({
      type: 'postgres',
      url: u.toString(),
      entities: [ENTITIES_GLOB],
      migrations: [MIGRATIONS_GLOB],
      migrationsTableName: MIGRATIONS_TABLE,
      subscribers: [TenantSubscriber],
      extra: { max: 4 },
    });
    await ds.initialize();
    await ds.runMigrations({ transaction: 'each' });
    ppe = new SafetyPpeService(ds.getRepository(SafetyPpe));
    drills = new SafetyDrillService(ds.getRepository(SafetyDrill));
    hazards = new SafetyHazardService(ds.getRepository(SafetyHazard));
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  const today = new Date().toISOString().slice(0, 10);

  it('PPE: receive, issue, return, lose and replace move the stock', async () => {
    const helmet = await as('store', () =>
      ppe.addItem({
        itemName: 'Safety helmet',
        category: 'Head',
        reorderLevel: 2,
        openingStock: 3,
        replaceEveryDays: 365,
      }),
    );
    expect(helmet).toMatchObject({ itemCode: 'PPE-0001', inStock: 3, status: 'in-stock' });
    await expect(
      as('store', () =>
        ppe.addItem({ itemName: 'Safety helmet', category: 'Head', reorderLevel: 1 }),
      ),
    ).rejects.toThrow(/already in the store/);

    const i1 = await as('store', () =>
      ppe.issue({ stockId: helmet.id, employeeName: 'Ravi', department: 'Welding' }),
    );
    expect(i1).toMatchObject({ recordType: 'issue', status: 'issued', condition: 'New' });
    expect(i1.itemCode).toMatch(/^ISS-\d{4}-0001$/);
    expect(i1.nextReplacement! > today).toBe(true);
    await expect(
      as('store', () => ppe.issue({ stockId: helmet.id, employeeName: 'Anu', quantity: 3 })),
    ).rejects.toThrow(/Only 2/);
    const i2 = await as('store', () => ppe.issue({ stockId: helmet.id, employeeName: 'Anu' }));
    let item = await ppe.findOne(helmet.id);
    expect(item).toMatchObject({ inStock: 1, status: 'reorder' });

    // Returned in good condition goes back on the shelf; lost is written off.
    await as('store', () => ppe.returnIssue(i1.id, 'Good'));
    await expect(as('store', () => ppe.returnIssue(i1.id, 'Good'))).rejects.toThrow(
      /already returned/,
    );
    await as('store', () => ppe.reportLost(i2.id, 'Fell from scaffold'));
    item = await ppe.findOne(helmet.id);
    expect(item.inStock).toBe(2);

    const i3 = await as('store', () => ppe.issue({ stockId: helmet.id, employeeName: 'Ravi' }));
    const { returned, issued } = await as('store', () =>
      ppe.replace(i3.id, 'Damaged', 'Cracked shell'),
    );
    expect(returned).toMatchObject({ status: 'replaced', condition: 'Damaged' });
    expect(issued).toMatchObject({ status: 'issued', employeeName: 'Ravi' });
    item = await ppe.findOne(helmet.id);
    expect(item).toMatchObject({ inStock: 0, status: 'out-of-stock' });
    await expect(as('store', () => ppe.replace(issued.id, 'Damaged', 'again'))).rejects.toThrow(
      /Only 0/,
    );

    item = await as('store', () => ppe.receive(helmet.id, { quantity: 10, reference: 'GRN-1' }));
    expect(item).toMatchObject({ inStock: 10, status: 'in-stock' });
    await expect(as('store', () => ppe.remove(issued.id))).rejects.toThrow(/kept for the record/);
    await expect(as('store', () => ppe.remove(helmet.id))).rejects.toThrow(/still with employees/);
    expect(await ppe.findAll(A, 'issue', 'issued')).toHaveLength(1);
  });

  it('Emergency: drill scheduled and completed, plan approved by someone else, reviewed and acknowledged', async () => {
    await expect(
      as('hse', () =>
        drills.scheduleDrill({
          drillType: 'Fire evacuation',
          location: 'Plant',
          scheduledDate: '2000-01-01',
          coordinator: 'A',
        }),
      ),
    ).rejects.toThrow(/today or later/);
    const plan = await as('hse', () =>
      drills.createPlan({
        name: 'Fire response',
        scenario: 'Fire evacuation',
        priority: 'Critical',
        coordinators: ['Meera'],
        steps: ['Raise alarm', 'Evacuate'],
      }),
    );
    expect(plan).toMatchObject({ code: 'EP-001', status: 'draft' });
    await expect(as('hse', () => drills.approvePlan(plan.id))).rejects.toThrow(/author/);
    await expect(as('emp', () => drills.acknowledgePlan(plan.id))).rejects.toThrow(/active plan/);
    const active = await as('plant-head', () => drills.approvePlan(plan.id));
    expect(active).toMatchObject({ status: 'active', conductedDate: today });
    expect(active.scheduledDate > today).toBe(true);
    await as('emp', () => drills.acknowledgePlan(plan.id));
    await expect(as('emp', () => drills.acknowledgePlan(plan.id))).rejects.toThrow(
      /already acknowledged/,
    );
    const reviewed = await as('hse', () => drills.reviewPlan(plan.id, 'Exit routes unchanged'));
    expect(reviewed.meta.reviews).toHaveLength(1);
    await expect(as('hse', () => drills.remove(plan.id))).rejects.toThrow(/Retire/);

    const drill = await as('hse', () =>
      drills.scheduleDrill({
        drillType: 'Fire evacuation',
        location: 'Block A',
        scheduledDate: today,
        coordinator: 'Meera',
        planId: plan.id,
      }),
    );
    expect(drill.code).toMatch(/^DRL-\d{4}-0001$/);
    expect(drill.meta.planCode).toBe('EP-001');
    const done = await as('hse', () =>
      drills.completeDrill(drill.id, {
        participants: 120,
        evacuationMinutes: 4,
        rating: 'Satisfactory',
        observations: [
          { text: 'Stairwell 4 light flickering', priority: 'High', owner: 'Maintenance' },
        ],
      }),
    );
    expect(done).toMatchObject({ status: 'completed', participants: 120, duration: '4 min' });
    await expect(as('hse', () => drills.cancelDrill(drill.id, 'x'))).rejects.toThrow(
      /scheduled drill/,
    );
    const closed = await as('maint', () =>
      drills.closeObservation(drill.id, 0, 'Fitting replaced'),
    );
    expect(closed.meta.observations[0]).toMatchObject({ done: true, doneBy: 'maint' });
    await expect(as('hse', () => drills.remove(drill.id))).rejects.toThrow(/kept for the record/);

    const c = await as('hse', () =>
      drills.addContact({
        kind: 'external',
        contactName: 'City Fire Station',
        role: 'Fire brigade',
        phone: '101',
      }),
    );
    expect(c).toMatchObject({ code: 'EC-0001', serviceType: 'Fire brigade' });
    const c2 = await as('hse', () =>
      drills.updateContact(c.id, {
        kind: 'internal',
        contactName: 'Meera',
        role: 'Fire warden',
        phone: '+91 98450 00000',
        ext: '221',
      }),
    );
    expect(c2.serviceType).toBeNull();
    expect(c2.meta.ext).toBe('221');
  });

  it('Risk: identify, assess, control, residual and close', async () => {
    const h = await as('hse', () =>
      hazards.identify({
        title: 'Unguarded press',
        category: 'Mechanical',
        location: 'Press shop',
      }),
    );
    expect(h).toMatchObject({ status: 'identified', identifiedBy: 'hse' });
    expect(h.code).toMatch(/^HAZ-\d{4}-0001$/);
    await expect(
      as('hse', () =>
        hazards.addControl(h.id, {
          control: 'x',
          hierarchy: 'Engineering',
          owner: 'm',
          dueDate: today,
        }),
      ),
    ).rejects.toThrow(/assessed/);
    const assessed = await as('hse', () =>
      hazards.assess(h.id, { severity: 5, likelihood: 4, owner: 'Press supervisor' }),
    );
    expect(assessed).toMatchObject({ riskScore: 20, riskLevel: 'Critical', status: 'assessed' });
    await expect(
      as('hse', () => hazards.residual(h.id, { severity: 2, likelihood: 2 })),
    ).rejects.toThrow(/at least one control/);
    await as('hse', () =>
      hazards.addControl(h.id, {
        control: 'Fit light curtain',
        hierarchy: 'Engineering',
        owner: 'maint',
        dueDate: today,
      }),
    );
    await expect(
      as('hse', () => hazards.residual(h.id, { severity: 2, likelihood: 2 })),
    ).rejects.toThrow(/not in place/);
    await as('maint', () => hazards.implementControl(h.id, 0, 'Installed'));
    await expect(
      as('hse', () => hazards.residual(h.id, { severity: 5, likelihood: 5 })),
    ).rejects.toThrow(/higher than the initial/);
    const high = await as('hse', () => hazards.residual(h.id, { severity: 5, likelihood: 2 }));
    expect(high.meta.residual).toMatchObject({ score: 10, level: 'High' });
    await expect(as('plant-head', () => hazards.close(h.id, 'ok'))).rejects.toThrow(/still High/);
    await as('hse', () => hazards.reopen(h.id, 'Need a guard as well'));
    await as('hse', () =>
      hazards.addControl(h.id, {
        control: 'Fixed guard',
        hierarchy: 'Engineering',
        owner: 'maint',
        dueDate: today,
      }),
    );
    await as('maint', () => hazards.implementControl(h.id, 1));
    await as('hse', () => hazards.residual(h.id, { severity: 2, likelihood: 2 }));
    await expect(as('hse', () => hazards.close(h.id, 'ok'))).rejects.toThrow(/cannot close/);
    const closed = await as('plant-head', () => hazards.close(h.id, 'Verified on the floor'));
    expect(closed.status).toBe('closed');
    await expect(as('hse', () => hazards.remove(h.id))).rejects.toThrow(/risk register/);
  });
});
