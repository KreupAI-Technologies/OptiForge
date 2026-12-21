import 'reflect-metadata';
import { NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  installTenantQueryFilter,
  TenantContext,
  TenantSubscriber,
} from '../../src/common/tenancy';
import { DockDoorController } from '../../src/modules/logistics/controllers/dock-door.controller';
import { YardVehicleController } from '../../src/modules/logistics/controllers/yard-vehicle.controller';
import { CrossDockOperationController } from '../../src/modules/logistics/controllers/cross-dock-operation.controller';
import {
  CrossDockOperation,
  DockDoor,
  YardVehicle,
} from '../../src/modules/logistics/entities/warehouse-yard.entity';
import {
  PackagingJob,
  PackagingMaterial,
  PackagingShippingBill,
  PackagingStaging,
} from '../../src/modules/packaging/entities/packaging.entity';
import { PackagingController } from '../../src/modules/packaging/packaging.controller';

/**
 * GAP-19: the packaging and dock/yard screens used raw SQL over tables
 * without a company column. Checks that they now only see and change the
 * caller's company's rows. Needs TENANT_TEST_DATABASE_URL.
 */
const url = process.env.TENANT_TEST_DATABASE_URL;
const describePg = url ? describe : describe.skip;

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const as = <T>(companyId: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId, isSystemAdmin: false }, fn);

describePg('packaging and yard screens are company-scoped', () => {
  let ds: DataSource;
  let packaging: PackagingController;
  let doors: DockDoorController;
  let yard: YardVehicleController;
  let crossDock: CrossDockOperationController;

  beforeAll(async () => {
    installTenantQueryFilter();
    ds = new DataSource({
      type: 'postgres',
      url,
      entities: [
        PackagingMaterial,
        PackagingJob,
        PackagingStaging,
        PackagingShippingBill,
        DockDoor,
        YardVehicle,
        CrossDockOperation,
      ],
      subscribers: [TenantSubscriber],
      synchronize: true,
      dropSchema: true,
    });
    await ds.initialize();
    packaging = new PackagingController(
      ds,
      ds.getRepository(PackagingMaterial),
      ds.getRepository(PackagingJob),
      ds.getRepository(PackagingStaging),
      ds.getRepository(PackagingShippingBill),
    );
    doors = new DockDoorController(ds, ds.getRepository(DockDoor));
    yard = new YardVehicleController(ds.getRepository(YardVehicle));
    crossDock = new CrossDockOperationController(ds.getRepository(CrossDockOperation));
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  it('stamps the caller company and lists only its rows', async () => {
    const mine = await as(A, () =>
      packaging.createMaterial({ name: 'Bubble wrap', projectId: 'P1' }),
    );
    await as(B, () => packaging.createMaterial({ name: 'Foam', projectId: 'P1' }));
    expect(mine.companyId).toBe(A);
    const listA = await as(A, () => packaging.listMaterials('P1'));
    expect(listA.map((m) => m.name)).toEqual(['Bubble wrap']);
    const listB = await as(B, () => packaging.listMaterials());
    expect(listB.map((m) => m.name)).toEqual(['Foam']);
  });

  it("refuses to read, change or delete another company's row", async () => {
    const job = await as(A, () => packaging.createJob({ productName: 'Sink unit', quantity: 2 }));
    await expect(
      as(B, () => packaging.updateJob(job.id, { status: 'Done' })),
    ).rejects.toBeInstanceOf(NotFoundException);
    const mat = await as(A, () => packaging.createMaterial({ name: 'Tape' }));
    await expect(as(B, () => packaging.deleteMaterial(mat.id))).rejects.toBeInstanceOf(
      NotFoundException,
    );
    const still = await ds.getRepository(PackagingJob).findOneByOrFail({ id: job.id });
    expect(still.status).toBe('In Queue');
  });

  it('numbers shipping bills and dock doors when the client leaves the number out', async () => {
    const bill = await as(A, () => packaging.createBill({ customerName: 'Acme' }));
    expect(bill.billNumber).toMatch(/^SB-\d{4}-00001$/);
    const door = await as(A, () => doors.create({ doorName: 'North' }));
    expect(door.doorNo).toBe('DOCK-001');
    expect(door.companyId).toBe(A);
  });

  it('keeps dock doors, yard vehicles and cross-dock operations apart', async () => {
    const door = await as(B, () => doors.create({ doorNo: 'B-01' }));
    await expect(as(A, () => doors.update(door.id, { status: 'occupied' }))).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect((await as(A, () => doors.findAll())).map((d) => d.doorNo)).not.toContain('B-01');

    await as(B, () => ds.getRepository(YardVehicle).save({ vehicleNo: 'KA-01', companyId: B }));
    await as(B, () =>
      ds.getRepository(CrossDockOperation).save({ operationNo: 'XD-1', companyId: B }),
    );
    expect(await as(A, () => yard.findAll())).toEqual([]);
    expect(await as(A, () => crossDock.findAll())).toEqual([]);
    expect((await as(B, () => yard.findAll())).map((v) => v.vehicleNo)).toEqual(['KA-01']);
  });

  it('assigns a waiting vehicle to an available dock door once', async () => {
    const door = await as(A, () => doors.create({ doorNo: 'A-DOCK-1' }));
    const v1 = await as(A, () =>
      ds
        .getRepository(YardVehicle)
        .save({ vehicleNo: 'MH-01', status: 'waiting', carrierName: 'Fast' }),
    );
    const v2 = await as(A, () =>
      ds.getRepository(YardVehicle).save({ vehicleNo: 'MH-02', status: 'waiting' }),
    );
    const assigned = await as(A, () => yard.assignDock(v1.id, { doorNo: 'A-DOCK-1' }));
    expect(assigned).toMatchObject({ status: 'at-dock', dockAssigned: 'A-DOCK-1' });
    const d = await as(A, () => ds.getRepository(DockDoor).findOneByOrFail({ id: door.id }));
    expect(d).toMatchObject({ status: 'occupied', currentVehicle: 'MH-01', carrier: 'Fast' });
    // The door is taken, and the first vehicle is no longer waiting.
    await expect(as(A, () => yard.assignDock(v2.id, { doorNo: 'A-DOCK-1' }))).rejects.toThrow(
      /occupied/,
    );
    await expect(as(A, () => yard.assignDock(v1.id, { doorNo: 'A-DOCK-1' }))).rejects.toThrow(
      /at-dock/,
    );
    // Another company's door doesn't exist for A.
    await expect(as(A, () => yard.assignDock(v2.id, { doorNo: 'B-01' }))).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
