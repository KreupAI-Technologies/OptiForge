import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Not, Repository } from 'typeorm';
import { PrismaService } from '../../prisma/prisma.service';
import { Trip, TripStatus } from '../entities/trip.entity';
import { FuelRecord } from '../entities/fuel-record.entity';
import { Shipment } from '../entities/shipment.entity';
import {
  buildSpendAnalytics,
  spendEntries,
  type FreightInvoiceCost,
  type TripCost,
} from './logistics-spend';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const day = (v: unknown): string | null =>
  v instanceof Date ? iso(v) : v ? String(v).slice(0, 10) : null;
const n = (v: unknown) => Number(v ?? 0) || 0;

/** Logistics spend for a period against the period of equal length before it. */
@Injectable()
export class LogisticsSpendService {
  constructor(
    @InjectRepository(Trip) private readonly trips: Repository<Trip>,
    @InjectRepository(FuelRecord) private readonly fuel: Repository<FuelRecord>,
    @InjectRepository(Shipment) private readonly shipments: Repository<Shipment>,
    private readonly prisma: PrismaService,
  ) {}

  async analytics(startDate?: string, endDate?: string) {
    for (const d of [startDate, endDate]) {
      if (d && (!DAY.test(d) || Number.isNaN(Date.parse(d)) || iso(new Date(d)) !== d)) {
        throw new BadRequestException('Dates must be valid YYYY-MM-DD dates');
      }
    }
    const to = endDate ?? iso(new Date());
    const from =
      startDate ?? iso(new Date(Date.UTC(Number(to.slice(0, 4)), Number(to.slice(5, 7)) - 6, 1)));
    if (from > to) throw new BadRequestException('startDate is after endDate');
    const days = Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1;
    const prevTo = iso(new Date(Date.parse(from) - 864e5));
    const prevFrom = iso(new Date(Date.parse(prevTo) - (days - 1) * 864e5));
    const lo = new Date(`${prevFrom}T00:00:00Z`);
    const hi = new Date(`${to}T23:59:59.999Z`);

    const tripRows = await this.trips.find({
      where: { actualStartTime: Between(lo, hi), status: Not(TripStatus.CANCELLED) },
    });
    const trips: TripCost[] = tripRows.map((t) => ({
      id: t.id,
      date: day(t.actualStartTime),
      fuel: n(t.fuelCost),
      tollsAndParking: n(t.tollCharges) + n(t.parkingCharges),
      maintenance: n(t.maintenanceCost),
      driverAllowance: n(t.driverAllowance),
      other: n(t.otherExpenses),
      distance: n(t.actualDistance),
    }));

    const fuelRows = await this.fuel.find({ where: { filledDate: Between(prevFrom, to) as any } });
    const fuel = fuelRows
      .filter((f) => String(f.status ?? '').toLowerCase() !== 'disputed')
      .map((f) => ({ date: day(f.filledDate), amount: n(f.totalCost), tripId: f.tripId ?? null }));

    const maintenanceRows = await this.prisma.vehicleMaintenance.findMany({
      where: { isActive: true, status: 'completed' },
      select: { actualDate: true, completedAt: true, totalCost: true, serviceCenterName: true },
    });
    const maintenance = maintenanceRows
      .map((m) => ({
        date: day(m.actualDate ?? m.completedAt),
        amount: n(m.totalCost),
        vendor: m.serviceCenterName,
      }))
      .filter((m) => m.date && m.date >= prevFrom && m.date <= to);

    const invoiceRows = await this.prisma.freightInvoice.findMany({
      where: {
        isActive: true,
        status: { notIn: ['draft', 'cancelled'] },
        invoiceDate: { gte: lo, lte: hi },
      },
      select: {
        invoiceDate: true,
        partyName: true,
        subtotal: true,
        totalAmount: true,
        amountPaid: true,
        dueDate: true,
        paymentDate: true,
      },
    });
    const invoices: FreightInvoiceCost[] = invoiceRows.map((i) => ({
      date: day(i.invoiceDate) as string,
      vendor: i.partyName || 'Unknown',
      amount: n(i.subtotal),
      total: n(i.totalAmount),
      paid: n(i.amountPaid),
      dueDate: day(i.dueDate),
      paidDate: day(i.paymentDate),
    }));

    const deliveries = await this.shipments.count({
      where: { actualDeliveryDate: Between(new Date(`${from}T00:00:00Z`), hi) as any },
    });

    return buildSpendAnalytics({
      from,
      to,
      prevFrom,
      prevTo,
      entries: spendEntries({ trips, fuel, maintenance, invoices }),
      invoices,
      trips,
      deliveries,
    });
  }
}
