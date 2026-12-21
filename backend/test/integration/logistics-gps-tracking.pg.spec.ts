import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { Attachment } from '../../src/modules/attachments/entities/attachment.entity';
import {
  Driver,
  DriverStatus,
  Shipment,
  ShipmentMode,
  ShipmentStatus,
  ShipmentType,
  TrackingEvent,
  Trip,
  TripStatus,
  Vehicle,
  VehiclePosition,
  VehicleStatus,
  VehicleType,
} from '../../src/modules/logistics/entities';
import {
  EXCEPTION_ETA_OVERDUE,
  EXCEPTION_GPS_SILENT,
  GpsTrackingService,
} from '../../src/modules/logistics/services/gps-tracking.service';

/**
 * GAP-23 GPS tracking on real migrations: batch ingest (validation,
 * idempotency, tenancy), geofence arrival on a trip and its shipments,
 * silent-GPS / overdue-ETA exceptions with their workflow, and proof of delivery.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'pm_e_gps_tracking_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(companyId: string, fn: () => Promise<T>, username = 'dispatcher') =>
  TenantContext.run({ companyId, userId: username, username, isSystemAdmin: false }, fn);
const inA = <T>(fn: () => Promise<T>, username?: string) => as(A, fn, username);

// Chennai depot -> Coimbatore customer site.
const ORIGIN = { lat: 13.0827, lng: 80.2707 };
const DEST = { lat: 11.0168, lng: 76.9558 };

describePg('GPS tracking', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let gps: GpsTrackingService;
  let vehicle: Vehicle;
  let trip: Trip;
  let shipment: Shipment;
  const T0 = new Date('2026-12-16T06:00:00Z');
  const at = (min: number) => new Date(T0.getTime() + min * 60_000);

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
    // The driver master has many HR columns that do not matter here.
    await ds.query(`DO $$ DECLARE r record; BEGIN
      FOR r IN SELECT column_name FROM information_schema.columns
               WHERE table_schema = 'public' AND table_name = 'logistics_drivers' AND is_nullable = 'NO' AND column_default IS NULL
                 AND column_name NOT IN ('id', 'driverCode') LOOP
        EXECUTE format('ALTER TABLE logistics_drivers ALTER COLUMN %I DROP NOT NULL', r.column_name);
      END LOOP; END $$;`);
    gps = new GpsTrackingService(ds);

    await inA(async () => {
      vehicle = await ds.getRepository(Vehicle).save({
        vehicleCode: 'TRK1',
        registrationNumber: 'TN-01-AB-1234',
        vehicleName: 'Truck 1',
        vehicleType: VehicleType.TRUCK,
        status: VehicleStatus.ACTIVE,
        make: 'Tata',
        model: '1612',
        year: 2024,
        loadCapacity: 8000,
        registrationDate: '2024-01-01',
        registrationExpiryDate: '2039-01-01',
      } as any);
      const driver = await ds.getRepository(Driver).save({
        driverCode: 'D1',
        firstName: 'Ravi',
        lastName: 'K',
        fullName: 'Ravi K',
        status: DriverStatus.ACTIVE,
        mobileNumber: '9000000001',
      } as any);
      trip = await ds.getRepository(Trip).save({
        tripNumber: 'TRIP-1',
        status: TripStatus.IN_PROGRESS,
        vehicleId: vehicle.id,
        driverId: driver.id,
        originName: 'Chennai depot',
        originAddress: 'Ambattur',
        originLatitude: ORIGIN.lat,
        originLongitude: ORIGIN.lng,
        destinationName: 'Coimbatore site',
        destinationAddress: 'Peelamedu',
        destinationLatitude: DEST.lat,
        destinationLongitude: DEST.lng,
        plannedStartTime: at(0),
        actualStartTime: at(0),
        plannedEndTime: at(480),
        estimatedDurationMinutes: 480,
        plannedDistance: 500,
      } as any);
      shipment = await ds.getRepository(Shipment).save({
        shipmentNumber: 'SHP-1',
        shipmentType: ShipmentType.OUTBOUND,
        shipmentMode: ShipmentMode.ROAD,
        status: ShipmentStatus.IN_TRANSIT,
        originName: 'Chennai depot',
        originAddress: 'Ambattur',
        destinationName: 'Hotel Annapoorna',
        destinationAddress: 'Peelamedu',
        tripId: trip.id,
        vehicleId: vehicle.id,
        projectId: 'proj-1',
        requiresSignature: true,
        plannedDeliveryDate: at(500),
      } as any);
    });
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('ingests a batch: rejects bad points one by one, ignores repeats, follows the running trip', async () => {
    const now = at(60);
    const res = await inA(() =>
      gps.ingest(
        {
          vehicleId: vehicle.id,
          points: [
            { latitude: 12.9, longitude: 79.9, speed: 62, recordedAt: at(30).toISOString() },
            {
              latitude: 12.5,
              longitude: 79.0,
              speed: 70,
              heading: 240,
              recordedAt: at(45).toISOString(),
            },
            { latitude: 95, longitude: 79, recordedAt: at(46).toISOString() },
            { latitude: 12, longitude: 200, recordedAt: at(47).toISOString() },
            { latitude: 12.4, longitude: 78.9, recordedAt: at(120).toISOString() },
            { latitude: 0, longitude: 0, recordedAt: at(48).toISOString() },
          ],
        },
        now,
      ),
    );
    expect(res).toMatchObject({ accepted: 2, duplicates: 0, tripId: trip.id, arrivals: [] });
    expect(res.rejected.map((r) => [r.index, r.reason])).toEqual([
      [2, 'latitude out of range'],
      [3, 'longitude out of range'],
      [4, 'recordedAt is in the future'],
      [5, 'no fix (0, 0)'],
    ]);

    const again = await inA(() =>
      gps.ingest(
        {
          vehicleId: vehicle.id,
          points: [
            { latitude: 12.5, longitude: 79.0, recordedAt: at(45).toISOString() },
            { latitude: 12.2, longitude: 78.6, speed: 65, recordedAt: at(55).toISOString() },
          ],
        },
        now,
      ),
    );
    expect(again).toMatchObject({ accepted: 1, duplicates: 1 });

    const rows = await ds.getRepository(VehiclePosition).find({ order: { recordedAt: 'ASC' } });
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => r.companyId === A && r.tripId === trip.id)).toBe(true);

    const t = await ds.getRepository(Trip).findOneByOrFail({ id: trip.id });
    expect(Number(t.currentLatitude)).toBeCloseTo(12.2);
    expect(new Date(t.lastLocationUpdateAt).toISOString()).toBe(at(55).toISOString());
    expect(Number(t.completionPercentage)).toBeGreaterThan(20);
    const v = await ds.getRepository(Vehicle).findOneByOrFail({ id: vehicle.id });
    expect(Number(v.lastKnownLongitude)).toBeCloseTo(78.6);

    // Another company sees neither the vehicle nor its positions.
    await expect(
      as(B, () =>
        gps.ingest(
          {
            vehicleId: vehicle.id,
            points: [{ latitude: 1, longitude: 1, recordedAt: at(1).toISOString() }],
          },
          now,
        ),
      ),
    ).rejects.toThrow(/not found/);
    expect(await as(B, () => gps.fleet(now))).toEqual([]);

    const fleet = await inA(() => gps.fleet(now));
    expect(fleet).toHaveLength(1);
    expect(fleet[0]).toMatchObject({
      registrationNumber: 'TN-01-AB-1234',
      latitude: 12.2,
      speed: 65,
      minutesSinceFix: 5,
      silent: false,
    });
    expect(fleet[0].trip).toMatchObject({ tripNumber: 'TRIP-1', destinationLatitude: DEST.lat });
  });

  it('raises a GPS-silent exception, and fresh positions close it', async () => {
    const r1 = await inA(() => gps.scan(at(120)));
    expect(r1.raised).toBe(1);
    expect(r1.events[0]).toMatchObject({
      exceptionType: EXCEPTION_GPS_SILENT,
      tripId: trip.id,
      exceptionStatus: 'Open',
    });
    expect(r1.events[0].eventNumber).toMatch(/^TE-\d{6}$/);
    expect((await inA(() => gps.scan(at(125)))).raised).toBe(0); // one open per trip

    // A device retrying an old batch is not a sign of life: the outage stays open.
    await inA(() =>
      gps.ingest(
        {
          vehicleId: vehicle.id,
          points: [{ latitude: 12.5, longitude: 79.0, recordedAt: at(45).toISOString() }],
        },
        at(128),
      ),
    );
    expect(
      (await inA(() => gps.listExceptions('Open'))).filter(
        (e) => e.exceptionType === EXCEPTION_GPS_SILENT,
      ),
    ).toHaveLength(1);

    await inA(() =>
      gps.ingest(
        {
          vehicleId: vehicle.id,
          points: [{ latitude: 11.5, longitude: 77.6, recordedAt: at(130).toISOString() }],
        },
        at(131),
      ),
    );
    const open = await inA(() => gps.listExceptions('Open'));
    expect(open.filter((e) => e.exceptionType === EXCEPTION_GPS_SILENT)).toEqual([]);
    const closed = await inA(() => gps.listExceptions('Resolved'));
    expect(closed[0]).toMatchObject({
      exceptionType: EXCEPTION_GPS_SILENT,
      resolvedBy: 'system',
      tripNumber: 'TRIP-1',
    });
  });

  it('detects arrival inside the destination geofence and moves the trip shipments on', async () => {
    const res = await inA(() =>
      gps.ingest(
        {
          vehicleId: vehicle.id,
          tripId: trip.id,
          points: [
            { latitude: 11.05, longitude: 76.99, recordedAt: at(400).toISOString() }, // ~5 km out
            { latitude: 11.0175, longitude: 76.9565, recordedAt: at(410).toISOString() }, // ~100 m
            { latitude: 11.0169, longitude: 76.9559, recordedAt: at(415).toISOString() },
          ],
        },
        at(416),
      ),
    );
    expect(res.arrivals).toEqual(['TRIP-1', 'SHP-1']);

    const t = await ds.getRepository(Trip).findOneByOrFail({ id: trip.id });
    expect(new Date(t.arrivedAt!).toISOString()).toBe(at(410).toISOString());
    expect(Number(t.completionPercentage)).toBe(100);
    const s = await ds.getRepository(Shipment).findOneByOrFail({ id: shipment.id });
    expect(s.status).toBe(ShipmentStatus.OUT_FOR_DELIVERY);
    expect(new Date(s.arrivedAt!).toISOString()).toBe(at(410).toISOString());

    const events = await ds.getRepository(TrackingEvent).find({ where: { status: 'Arrived' } });
    expect(events.map((e) => [e.tripId, e.shipmentId ?? null, e.companyId])).toEqual(
      expect.arrayContaining([
        [trip.id, null, A],
        [trip.id, shipment.id, A],
      ]),
    );

    // Arrival is raised once.
    const again = await inA(() =>
      gps.ingest(
        {
          vehicleId: vehicle.id,
          points: [{ latitude: 11.0168, longitude: 76.9558, recordedAt: at(420).toISOString() }],
        },
        at(421),
      ),
    );
    expect(again.arrivals).toEqual([]);

    const trace = await inA(() => gps.shipmentTrace(shipment.id));
    expect(trace.points.length).toBe(8);
    expect(trace.distanceTravelledKm).toBeGreaterThan(200);
    expect(trace.distanceRemainingKm).toBeLessThan(0.1);
    expect(trace.destination).toMatchObject({ latitude: DEST.lat, longitude: DEST.lng });
  });

  it('flags an overdue ETA and runs acknowledge, escalate and resolve', async () => {
    await ds.getRepository(Trip).update(trip.id, { arrivedAt: null });
    await ds
      .getRepository(Shipment)
      .update(shipment.id, { arrivedAt: null, status: ShipmentStatus.IN_TRANSIT });
    const r = await inA(() => gps.scan(at(600)));
    const overdue = r.events.filter((e) => e.exceptionType === EXCEPTION_ETA_OVERDUE);
    expect(
      overdue.map((e) => [e.tripId ? 'trip' : '', e.shipmentId ?? null, e.delayMinutes]),
    ).toEqual(
      expect.arrayContaining([
        ['trip', null, 120],
        ['trip', shipment.id, 100],
      ]),
    );
    expect((await ds.getRepository(Trip).findOneByOrFail({ id: trip.id })).status).toBe(
      TripStatus.DELAYED,
    );

    const ex = overdue.find((e) => e.shipmentId === shipment.id)!;
    const ack = await inA(() => gps.acknowledge(ex.id, 'Calling the driver'), 'ops-lead');
    expect(ack).toMatchObject({ exceptionStatus: 'Acknowledged', acknowledgedBy: 'ops-lead' });
    await expect(inA(() => gps.acknowledge(ex.id))).rejects.toThrow(/already Acknowledged/);
    const esc = await inA(() =>
      gps.escalate(ex.id, { escalatedTo: 'Logistics manager', note: 'Customer waiting' }),
    );
    expect(esc).toMatchObject({
      exceptionStatus: 'Escalated',
      escalatedTo: 'Logistics manager',
      severity: 'Error',
    });
    expect(esc.notes).toMatch(/Calling the driver[\s\S]*Customer waiting/);
    const res = await inA(() =>
      gps.resolve(ex.id, { resolution: 'Truck stuck at toll, delivering tomorrow' }),
    );
    expect(res).toMatchObject({
      exceptionStatus: 'Resolved',
      isResolved: true,
      resolvedBy: 'dispatcher',
    });
    await expect(inA(() => gps.resolve(ex.id, { resolution: 'x' }))).rejects.toThrow(
      /already resolved/,
    );
    await expect(as(B, () => gps.acknowledge(ex.id))).rejects.toThrow(/not found/);

    const manual = await inA(() =>
      gps.reportException({
        shipmentId: shipment.id,
        exceptionType: 'Damage',
        severity: 'Critical',
        description: 'Crate 3 dented',
      }),
    );
    expect(manual).toMatchObject({
      isException: true,
      exceptionStatus: 'Open',
      tripId: trip.id,
      severity: 'Critical',
    });
  });

  it('records proof of delivery with signature, photos and location', async () => {
    const file = (name: string, entityId = shipment.id) =>
      inA(() =>
        ds.getRepository(Attachment).save({
          entityType: 'logistics-shipment-pod',
          entityId,
          fileName: name,
          mimeType: 'image/png',
          size: 10,
          storageKey: `k/${name}`,
        } as any),
      );
    const sig = await file('signature.png');
    const photo = await file('photo.jpg');
    const other = await file('other.jpg', trip.id);

    await expect(inA(() => gps.recordPod(shipment.id, { receivedByName: 'Mani' }))).rejects.toThrow(
      /requires the recipient/,
    );
    await expect(
      inA(() =>
        gps.recordPod(shipment.id, {
          receivedByName: 'Mani',
          signatureAttachmentId: sig.id,
          photoAttachmentIds: [other.id],
        }),
      ),
    ).rejects.toThrow(/not a file of this shipment/);

    const done = await inA(() =>
      gps.recordPod(shipment.id, {
        receivedByName: 'Mani',
        receivedByDesignation: 'Stores',
        signatureAttachmentId: sig.id,
        photoAttachmentIds: [photo.id],
        latitude: 11.0168,
        longitude: 76.9558,
        remarks: 'All crates received',
      }),
    );
    expect(done).toMatchObject({
      status: ShipmentStatus.DELIVERED,
      deliveredToName: 'Mani',
      deliverySignatureUrl: `/attachments/${sig.id}/download`,
    });
    expect(done.deliveryPhotos).toEqual([
      expect.objectContaining({
        url: `/attachments/${photo.id}/download`,
        description: 'photo.jpg',
      }),
    ]);
    const ev = await ds
      .getRepository(TrackingEvent)
      .findOneByOrFail({ shipmentId: shipment.id, eventType: 'Delivered' as any });
    expect(ev).toMatchObject({ receivedByName: 'Mani', companyId: A });
    expect(Number(ev.latitude)).toBeCloseTo(11.0168);
    const queue = await inA(() => gps.podQueue());
    expect(queue.delivered.map((s) => s.id)).toEqual([shipment.id]);
    await expect(
      inA(() => gps.recordPod(shipment.id, { receivedByName: 'Again' })),
    ).rejects.toThrow(/is Delivered/);
  });
});
