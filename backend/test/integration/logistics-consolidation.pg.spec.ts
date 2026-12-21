import 'reflect-metadata';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import * as L from '../../src/modules/logistics/entities';
import {
  Shipment,
  ShipmentMode,
  ShipmentStatus,
  ShipmentType,
  Trip,
  TripStatus,
  Vehicle,
  VehicleStatus,
  VehicleType,
  Driver,
  DriverStatus,
} from '../../src/modules/logistics/entities';
import { ConsolidationService } from '../../src/modules/logistics/services/consolidation.service';

/**
 * Load consolidation over real shipments, vehicles and trips (it used to work
 * on ten invented orders with a flat 500 per shipment).
 * Set TENANT_TEST_DATABASE_URL to run it.
 */
const url = process.env.TENANT_TEST_DATABASE_URL;
const describePg = url ? describe : describe.skip;

describePg('ConsolidationService on a real PostgreSQL', () => {
  let ds: DataSource;
  let service: ConsolidationService;
  let n = 0;
  let small: Vehicle;
  let large: Vehicle;
  let driver: Driver;

  const shipment = (p: Partial<Shipment>) =>
    ds.getRepository(Shipment).save({
      shipmentNumber: `SHP-${++n}`,
      shipmentType: ShipmentType.OUTBOUND,
      shipmentMode: ShipmentMode.ROAD,
      status: ShipmentStatus.CONFIRMED,
      originName: 'Main Plant',
      originAddress: 'Plot 1, Industrial Area',
      originCity: 'Chennai',
      destinationType: 'Customer',
      destinationAddress: `${n} Street`,
      totalWeight: 100,
      totalVolume: 1,
      freightCharges: 3000,
      estimatedDistance: 40,
      estimatedDurationMinutes: 120,
      plannedDeliveryDate: new Date('2027-01-10T10:00:00Z'),
      ...p,
    } as any);

  const vehicle = (code: string, p: Partial<Vehicle>) =>
    ds.getRepository(Vehicle).save({
      vehicleCode: code,
      registrationNumber: `TN-${code}`,
      vehicleName: code,
      vehicleType: VehicleType.TRUCK,
      status: VehicleStatus.ACTIVE,
      make: 'Make',
      model: 'Model',
      year: 2024,
      registrationDate: '2024-01-01',
      registrationExpiryDate: '2039-01-01',
      ...p,
    } as any);

  beforeAll(async () => {
    ds = new DataSource({
      type: 'postgres',
      url,
      entities: Object.values(L).filter((v) => typeof v === 'function') as any,
      synchronize: true,
      dropSchema: true,
    });
    await ds.initialize();
    await ds.query(`DO $$ DECLARE r record; BEGIN
      FOR r IN SELECT conname, conrelid::regclass AS t FROM pg_constraint
               WHERE contype = 'f' AND connamespace = 'public'::regnamespace LOOP
        EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.t, r.conname);
      END LOOP; END $$;`);
    // The driver master has many required HR columns that don't matter here.
    await ds.query(`DO $$ DECLARE r record; BEGIN
      FOR r IN SELECT column_name FROM information_schema.columns
               WHERE table_schema = 'public' AND table_name = 'logistics_drivers' AND is_nullable = 'NO' AND column_default IS NULL
                 AND column_name NOT IN ('id', 'driverCode') LOOP
        EXECUTE format('ALTER TABLE logistics_drivers ALTER COLUMN %I DROP NOT NULL', r.column_name);
      END LOOP; END $$;`);
    service = new ConsolidationService(ds);

    small = await vehicle('VAN1', {
      vehicleType: VehicleType.VAN,
      loadCapacity: 500,
      volumeCapacity: 5,
    } as any);
    large = await vehicle('TRK1', { loadCapacity: 1000, volumeCapacity: 20 } as any);
    await vehicle('TRK-DOWN', {
      loadCapacity: 50000,
      status: VehicleStatus.UNDER_MAINTENANCE,
    } as any);
    driver = await ds.getRepository(Driver).save({
      driverCode: 'D1',
      firstName: 'Ravi',
      lastName: 'K',
      fullName: 'Ravi K',
      status: DriverStatus.ACTIVE,
      mobileNumber: '9000000000',
      licenseNumber: 'LIC1',
      licenseIssueDate: '2020-01-01',
      licenseExpiryDate: '2040-01-01',
      joiningDate: '2020-01-01',
    } as any);

    // Customer A in Coimbatore: three shipments, 1,200 kg together.
    await shipment({
      destinationId: 'cust-a',
      destinationName: 'Customer A',
      destinationCity: 'Coimbatore',
      destinationState: 'TN',
      totalWeight: 400,
    } as any);
    await shipment({
      destinationId: 'cust-a',
      destinationName: 'Customer A',
      destinationCity: 'Coimbatore',
      destinationState: 'TN',
      totalWeight: 400,
    } as any);
    await shipment({
      destinationId: 'cust-a',
      destinationName: 'Customer A',
      destinationCity: 'Coimbatore',
      destinationState: 'TN',
      totalWeight: 400,
    } as any);
    // Customer B in Madurai: two shipments, one needs refrigeration.
    await shipment({
      destinationId: 'cust-b',
      destinationName: 'Customer B',
      destinationCity: 'Madurai',
      destinationState: 'TN',
      totalWeight: 50,
    } as any);
    await shipment({
      destinationId: 'cust-b',
      destinationName: 'Customer B',
      destinationCity: 'Madurai',
      destinationState: 'TN',
      totalWeight: 50,
      requiresRefrigeration: true,
    } as any);
    // Not pending: already dispatched, inbound, and already on a trip.
    await shipment({
      destinationId: 'cust-a',
      destinationCity: 'Coimbatore',
      status: ShipmentStatus.DISPATCHED,
    } as any);
    await shipment({
      destinationId: 'cust-a',
      destinationCity: 'Coimbatore',
      shipmentType: ShipmentType.INBOUND,
    } as any);
    await shipment({
      destinationId: 'cust-a',
      destinationCity: 'Coimbatore',
      tripId: '00000000-0000-0000-0000-000000000001',
    } as any);

    // Cost history: one completed truck trip that cost 5,000.
    await ds.getRepository(Trip).save({
      tripNumber: 'TRP-OLD-1',
      status: TripStatus.COMPLETED,
      vehicleId: large.id,
      driverId: driver.id,
      originName: 'Main Plant',
      originAddress: 'x',
      destinationName: 'y',
      destinationAddress: 'y',
      plannedStartTime: new Date(Date.now() - 10 * 86_400_000),
      plannedEndTime: new Date(Date.now() - 10 * 86_400_000 + 3_600_000),
      estimatedDurationMinutes: 60,
      plannedDistance: 50,
      totalExpenses: 5000,
    } as any);
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  it('lists only outbound road shipments that are pending and not on a trip', async () => {
    const pending = await service.getPendingOrders();
    expect(pending).toHaveLength(5);
    expect(pending[0].deliveryAddress.zone).toBe('Coimbatore, TN');
  });

  it('packs a group into real vehicles and prices it from trip history', async () => {
    const all = await service.findConsolidationOpportunities();
    const custA = all.filter(
      (s) => s.type === 'same_customer' && s.orders[0].customerId === 'cust-a',
    );
    // 1,200 kg is over the 1,000 kg truck, so it splits into a two-shipment load;
    // the third shipment alone is not a consolidation.
    expect(custA).toHaveLength(1);
    const load = custA[0];
    expect(load.orders).toHaveLength(2);
    expect(load.totalWeight).toBe(800);
    expect(load.vehicle?.vehicleCode).toBe('TRK1');
    expect(load.utilizationPercent).toBe(80);
    expect(load.currentCost).toBe(6000);
    expect(load.estimatedCost).toBe(5000);
    expect(load.estimatedSavings).toBe(1000);

    // Customer B: the refrigerated shipment is kept out, leaving one, so no
    // customer suggestion; and it is never mixed into any other load.
    expect(all.some((s) => s.type === 'same_customer' && s.orders[0].customerId === 'cust-b')).toBe(
      false,
    );
    expect(all.some((s) => s.orders.some((o) => o.requiresRefrigeration))).toBe(false);
    const byDate = all.find((s) => s.type === 'same_route')!;
    expect(byDate.warnings.join(' ')).toMatch(/refrigerated or hazardous/);
    // The same Coimbatore set is not suggested twice under another reason.
    const keys = all.map((s) => s.id.split(':')[1]);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('leaves cost unknown rather than guessing when there is no history', async () => {
    await shipment({
      destinationId: 'cust-c',
      destinationName: 'C',
      destinationCity: 'Salem',
      totalWeight: 100,
    } as any);
    await shipment({
      destinationId: 'cust-c',
      destinationName: 'C',
      destinationCity: 'Salem',
      totalWeight: 100,
    } as any);
    const all = await service.findConsolidationOpportunities();
    const c = all.find((s) => s.type === 'same_customer' && s.orders[0].customerId === 'cust-c')!;
    expect(c.vehicle?.vehicleCode).toBe('VAN1');
    expect(c.estimatedCost).toBeNull();
    expect(c.estimatedSavings).toBeNull();
    expect(c.warnings.join(' ')).toMatch(/No completed trips/);
  });

  it('creates a real trip, links the shipments and refuses to reuse them', async () => {
    const pending = (await service.getPendingOrders()).filter((o) => o.customerId === 'cust-c');
    const trip = await service.consolidateOrders(
      {
        shipmentIds: pending.map((o) => o.id),
        vehicleId: small.id,
        driverId: driver.id,
        plannedStartTime: '2027-01-10T03:00:00Z',
        type: 'same_customer',
      },
      { username: 'planner' },
    );
    expect(trip.tripNumber).toMatch(/^TRP-\d{6}-00001$/);
    expect(trip.totalOrders).toBe(2);
    expect(trip.totalWeight).toBe(200);
    expect(trip.utilizationPercent).toBe(40);
    expect(trip.individualFreight).toBe(6000);
    expect(trip.plannedEndTime).toBe('2027-01-10T05:00:00.000Z');

    const linked = await ds.getRepository(Shipment).findBy({ tripId: trip.id });
    expect(linked).toHaveLength(2);
    expect(linked.every((s) => s.vehicleId === small.id && s.driverId === driver.id)).toBe(true);
    const saved = await ds.getRepository(Trip).findOneByOrFail({ id: trip.id });
    expect(saved.createdBy).toBe('planner');

    await expect(
      service.consolidateOrders({
        shipmentIds: [pending[0].id],
        vehicleId: small.id,
        driverId: driver.id,
        plannedStartTime: '2027-01-11T03:00:00Z',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('refuses a load over the vehicle capacity or on a vehicle that is down', async () => {
    const a = (await service.getPendingOrders()).filter((o) => o.customerId === 'cust-a');
    await expect(
      service.consolidateOrders({
        shipmentIds: a.map((o) => o.id),
        vehicleId: small.id,
        driverId: driver.id,
        plannedStartTime: '2027-01-10T03:00:00Z',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    const down = await ds.getRepository(Vehicle).findOneByOrFail({ vehicleCode: 'TRK-DOWN' });
    await expect(
      service.consolidateOrders({
        shipmentIds: [a[0].id],
        vehicleId: down.id,
        driverId: driver.id,
        plannedStartTime: '2027-01-10T03:00:00Z',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('dispatches the trip and reports measured savings once it is completed', async () => {
    const [trip] = await ds.getRepository(Trip).find({ where: { status: TripStatus.PLANNED } });
    const out = await service.dispatchConsolidation(trip.id, { username: 'dispatcher' });
    expect(out.status).toBe(TripStatus.IN_PROGRESS);
    const shipped = await ds.getRepository(Shipment).findBy({ tripId: trip.id });
    expect(shipped.every((s) => s.status === ShipmentStatus.DISPATCHED && s.dispatchedDate)).toBe(
      true,
    );
    await expect(service.dispatchConsolidation(trip.id)).rejects.toBeInstanceOf(ConflictException);

    let report = await service.getConsolidationReport();
    expect(report.totalConsolidations).toBe(1); // the history trip was not a consolidation
    expect(report.totalOrdersConsolidated).toBe(2);
    expect(report.avgUtilization).toBe(40);
    expect(report.totalSavings).toBe(0);
    expect(report.avgSavingsPercent).toBeNull();

    await ds
      .getRepository(Trip)
      .update(trip.id, { status: TripStatus.COMPLETED, totalExpenses: 4500 });
    report = await service.getConsolidationReport();
    expect(report.totalSavings).toBe(1500);
    expect(report.avgSavingsPercent).toBe(25);
    expect(report.byType).toEqual({ same_customer: 1 });
  });

  it('compares in kg and m3 and does not let an unknown volume hide a known one', async () => {
    const c = { destinationId: 'cust-c', destinationName: 'Customer C', destinationCity: 'Salem' };
    const twoTonnes = await shipment({ ...c, totalWeight: 2, weightUnit: 't' } as any);
    const light = await shipment({ ...c, totalWeight: 10, weightUnit: 'kg' } as any);
    const plan = (ids: string[]) =>
      service.consolidateOrders({
        shipmentIds: ids,
        vehicleId: small.id, // 500 kg, 5 m3
        driverId: driver.id,
        plannedStartTime: '2027-01-11T03:00:00Z',
      });
    // 2 t is 2,000 kg, not "2" on a 500 kg van.
    await expect(plan([twoTonnes.id, light.id])).rejects.toThrow(/2010 kg exceeds/);
    const bulky = await shipment({ ...c, totalWeight: 10, totalVolume: 20 } as any);
    const unknown = await shipment({ ...c, totalWeight: 10, totalVolume: null } as any);
    await expect(plan([bulky.id, unknown.id])).rejects.toThrow(/Volume 20 m3 exceeds/);
    const odd = await shipment({ ...c, totalWeight: 10, weightUnit: 'stone' } as any);
    await expect(plan([odd.id, light.id])).rejects.toThrow(/unknown weight unit/);
  });
});
