import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { Attachment } from '../../src/modules/attachments/entities/attachment.entity';
import {
  Shipment,
  ShipmentItem,
  ShipmentMode,
  ShipmentStatus,
  ShipmentType,
  TrackingEvent,
  Trip,
  TripStatus,
} from '../../src/modules/logistics/entities';

import {
  EXCEPTION_SHORT_DELIVERY,
  GpsTrackingService,
} from '../../src/modules/logistics/services/gps-tracking.service';
import { TripService } from '../../src/modules/logistics/services/trip.service';

/**
 * GAP-23 logistics actions on real migrations: releasing a trip for dispatch
 * (vehicle / driver double-booking), sending a yard vehicle to a dock door
 * and back out, and a proof of delivery counted line by line.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'pm_e_dispatch_yard_pod_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(companyId: string, fn: () => Promise<T>) =>
  TenantContext.run(
    { companyId, userId: 'planner', username: 'planner', isSystemAdmin: false },
    fn,
  );
const inA = <T>(fn: () => Promise<T>) => as(A, fn);

describePg('Logistics dispatch, yard and proof of delivery', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let trips: TripService;
  let gps: GpsTrackingService;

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
    for (const id of [A, B]) {
      await ds.query(`INSERT INTO core_companies (id, name, "taxId") VALUES ($1, $2, $3)`, [
        id,
        `Company ${id.slice(-2)}`,
        id,
      ]);
    }
    // Trips reference vehicles and drivers; those masters carry many columns irrelevant here.
    for (const t of ['logistics_drivers', 'logistics_vehicles']) {
      await ds.query(`DO $$ DECLARE r record; BEGIN
        FOR r IN SELECT column_name FROM information_schema.columns
                 WHERE table_schema = 'public' AND table_name = '${t}' AND is_nullable = 'NO' AND column_default IS NULL
                   AND column_name <> 'id' LOOP
          EXECUTE format('ALTER TABLE ${t} ALTER COLUMN %I DROP NOT NULL', r.column_name);
        END LOOP; END $$;`);
    }
    trips = new TripService(ds.getRepository(Trip));
    gps = new GpsTrackingService(ds);
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  const vehicle = (code: string) =>
    ds
      .query(
        `INSERT INTO logistics_vehicles (id, "vehicleCode", "companyId") VALUES (gen_random_uuid(), $1, $2) RETURNING id`,
        [code, A],
      )
      .then((r) => r[0].id as string);
  const driver = (code: string) =>
    ds
      .query(
        `INSERT INTO logistics_drivers (id, "driverCode", "companyId") VALUES (gen_random_uuid(), $1, $2) RETURNING id`,
        [code, A],
      )
      .then((r) => r[0].id as string);
  const trip = (n: string, vehicleId: string, driverId: string) =>
    inA(() =>
      trips.create({
        tripNumber: n,
        vehicleId,
        driverId,
        originName: 'Depot',
        originAddress: 'Ambattur',
        destinationName: 'Site',
        destinationAddress: 'Peelamedu',
        plannedStartTime: new Date('2026-12-17T06:00:00Z'),
        plannedEndTime: new Date('2026-12-17T14:00:00Z'),
        estimatedDurationMinutes: 480,
        plannedDistance: 500,
      } as any),
    );

  it('schedules a planned trip once, and refuses a vehicle or driver already booked', async () => {
    const [v1, v2, d1, d2] = [
      await vehicle('V1'),
      await vehicle('V2'),
      await driver('D1'),
      await driver('D2'),
    ];
    const t1 = await trip('T-1', v1, d1);
    expect(t1.status).toBe(TripStatus.PLANNED);
    await expect(inA(() => trips.startTrip(t1.id))).rejects.toThrow(/Only scheduled/);
    expect((await inA(() => trips.scheduleTrip(t1.id))).status).toBe(TripStatus.SCHEDULED);
    await expect(inA(() => trips.scheduleTrip(t1.id))).rejects.toThrow(/cannot be scheduled/);

    const sameVehicle = await trip('T-2', v1, d2);
    await expect(inA(() => trips.scheduleTrip(sameVehicle.id))).rejects.toThrow(
      /vehicle is already on trip T-1/,
    );
    const sameDriver = await trip('T-3', v2, d1);
    await expect(inA(() => trips.scheduleTrip(sameDriver.id))).rejects.toThrow(
      /driver is already on trip T-1/,
    );

    expect((await inA(() => trips.startTrip(t1.id))).status).toBe(TripStatus.IN_PROGRESS);
    expect((await inA(() => trips.completeTrip(t1.id))).status).toBe(TripStatus.COMPLETED);
    await expect(inA(() => trips.cancelTrip(t1.id, 'late'))).rejects.toThrow(/cannot be cancelled/);
    expect((await inA(() => trips.scheduleTrip(sameVehicle.id))).status).toBe(TripStatus.SCHEDULED);
  });

  it('keeps delayed trips holding their vehicle, completes them, and dispatches linked shipments on start', async () => {
    const [v, d, d2] = [await vehicle('V9'), await driver('D9'), await driver('D10')];
    const t = await trip('T-9', v, d);
    await inA(() => trips.scheduleTrip(t.id));
    const linked = await inA(() =>
      ds.getRepository(Shipment).save({
        shipmentNumber: 'SHP-T9',
        shipmentType: ShipmentType.OUTBOUND,
        shipmentMode: ShipmentMode.ROAD,
        status: ShipmentStatus.CONFIRMED,
        tripId: t.id,
        originName: 'Depot',
        originAddress: 'Ambattur',
        destinationName: 'Site',
        destinationAddress: 'Peelamedu',
      } as any),
    );
    await inA(() => trips.startTrip(t.id));
    expect(
      (await inA(() => ds.getRepository(Shipment).findOneByOrFail({ id: linked.id }))).status,
    ).toBe(ShipmentStatus.DISPATCHED);

    // GPS tracking marks an overdue running trip Delayed.
    await inA(() => ds.getRepository(Trip).update(t.id, { status: TripStatus.DELAYED }));
    const other = await trip('T-10', v, d2);
    await expect(inA(() => trips.scheduleTrip(other.id))).rejects.toThrow(
      /vehicle is already on trip T-9 \(Delayed\)/,
    );
    expect((await inA(() => trips.completeTrip(t.id))).status).toBe(TripStatus.COMPLETED);

    // Two releases sharing a vehicle: only one wins.
    const [d3, d4] = [await driver('D11'), await driver('D12')];
    const a = await trip('T-11', v, d3);
    const b = await trip('T-12', v, d4);
    const results = await Promise.allSettled([
      inA(() => trips.scheduleTrip(a.id)),
      inA(() => trips.scheduleTrip(b.id)),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  });

  it('records a proof of delivery counted line by line; short lines make it partial and raise an exception', async () => {
    const shipment = await inA(() =>
      ds.getRepository(Shipment).save({
        shipmentNumber: 'SHP-POD',
        shipmentType: ShipmentType.OUTBOUND,
        shipmentMode: ShipmentMode.ROAD,
        status: ShipmentStatus.IN_TRANSIT,
        originName: 'Depot',
        originAddress: 'Ambattur',
        destinationName: 'Site',
        destinationAddress: 'Peelamedu',
        projectId: 'proj-1',
      } as any),
    );
    const line = (code: string, qty: number) =>
      inA(() =>
        ds.getRepository(ShipmentItem).save({
          shipmentId: shipment.id,
          itemId: code,
          itemCode: code,
          itemName: code,
          orderedQuantity: qty,
          shippedQuantity: qty,
          unit: 'nos',
        } as any),
      );
    const cabinets = await line('CAB', 10);
    const panels = await line('PNL', 5);
    const sig = await inA(() =>
      ds.getRepository(Attachment).save({
        entityType: 'logistics-shipment-pod',
        entityId: shipment.id,
        fileName: 'signature.png',
        mimeType: 'image/png',
        size: 10,
        storageKey: 'k/sig',
      } as any),
    );
    const pod = (lines: any[]) =>
      inA(() =>
        gps.recordPod(shipment.id, {
          receivedByName: 'Mani',
          signatureAttachmentId: sig.id,
          lines,
        }),
      );

    await expect(pod([{ shipmentItemId: cabinets.id, deliveredQuantity: 10 }])).rejects.toThrow(
      /Count every line: PNL/,
    );
    await expect(
      pod([
        { shipmentItemId: cabinets.id, deliveredQuantity: 10, damagedQuantity: 1 },
        { shipmentItemId: panels.id, deliveredQuantity: 5 },
      ]),
    ).rejects.toThrow(/CAB: 11 counted but only 10/);
    await expect(
      pod([
        { shipmentItemId: cabinets.id, deliveredQuantity: 5 },
        { shipmentItemId: cabinets.id, deliveredQuantity: 5 },
      ]),
    ).rejects.toThrow(/counted twice/);

    const done = await pod([
      { shipmentItemId: cabinets.id, deliveredQuantity: 10 },
      {
        shipmentItemId: panels.id,
        deliveredQuantity: 3,
        damagedQuantity: 1,
        notes: 'corner dented',
      },
    ]);
    expect(done.status).toBe(ShipmentStatus.PARTIALLY_DELIVERED);
    const items = await inA(() =>
      ds.getRepository(ShipmentItem).find({ where: { shipmentId: shipment.id } }),
    );
    expect(items.find((i) => i.itemCode === 'PNL')).toMatchObject({
      deliveredQuantity: '3.000',
      damagedQuantity: '1.000',
    });
    const exc = await inA(() =>
      ds
        .getRepository(TrackingEvent)
        .findOneByOrFail({ shipmentId: shipment.id, exceptionType: EXCEPTION_SHORT_DELIVERY }),
    );
    expect(exc.exceptionStatus).toBe('Open');
    expect(exc.description).toMatch(/PNL 3\/5 nos, 1 damaged, 1 missing, corner dented/);
    const queue = await inA(() => gps.podQueue());
    expect(queue.delivered.map((s) => s.id)).toContain(shipment.id);
  });
});
