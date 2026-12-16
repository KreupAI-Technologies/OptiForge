import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { TenantContext } from '../../../common/tenancy';

/**
 * The port, packaging-type and carrier screens speak a simpler shape than the
 * Prisma models behind those tables (code/name/type instead of
 * portCode/portName/portType, and so on). These functions translate both
 * ways, so the screens keep working on the schema the migrations build.
 */

export function requireCompany(): string {
  const companyId = TenantContext.companyId();
  if (!companyId) {
    throw new BadRequestException('Pick a company before creating master data');
  }
  return companyId;
}

const num = (v: Prisma.Decimal | number | null | undefined): number => (v == null ? 0 : Number(v));
const text = (v: unknown): string | undefined => (v == null || v === '' ? undefined : String(v));
const bool = (v: unknown): boolean | undefined =>
  v === undefined || v === null ? undefined : v === true || v === 'true';
const decimal = (v: unknown, field: string): number | undefined => {
  if (v === undefined || v === null || v === '') return undefined;
  const n = Number(v);
  if (!Number.isFinite(n)) throw new BadRequestException(`${field} must be a number`);
  return n;
};
const strings = (v: unknown): string[] | undefined => {
  if (v === undefined || v === null) return undefined;
  if (!Array.isArray(v)) throw new BadRequestException('facilities must be a list');
  return v.map(String);
};

/** Drops undefined keys, so an update only touches what the client sent. */
function defined<T extends Record<string, unknown>>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

// Ports
export function portOut(p: Prisma.PortGetPayload<object>) {
  return {
    id: p.id,
    code: p.portCode,
    name: p.portName,
    portCode: p.unlocode,
    type: p.portType,
    country: p.country,
    state: p.state,
    city: p.city,
    facilities: p.facilities,
    customsAvailable: p.customsAvailable,
    status: p.status,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

export function portIn(body: any, creating: boolean) {
  const data = defined({
    portCode: text(body?.code),
    portName: text(body?.name),
    unlocode: text(body?.portCode),
    portType: text(body?.type),
    country: text(body?.country),
    state: text(body?.state),
    city: text(body?.city),
    facilities: strings(body?.facilities),
    customsAvailable: bool(body?.customsAvailable),
    status: text(body?.status),
  });
  if (data.status !== undefined) (data as any).isActive = data.status !== 'Inactive';
  if (!creating) return data;
  if (!data.portCode || !data.portName) throw new BadRequestException('code and name are required');
  return {
    portType: 'Seaport',
    country: '',
    city: '',
    ...data,
    portCode: data.portCode,
    portName: data.portName,
  };
}

// Packaging types
export function packagingTypeOut(p: Prisma.PackagingTypeGetPayload<object>) {
  return {
    id: p.id,
    code: p.packagingCode,
    name: p.packagingName,
    type: p.category,
    material: p.material,
    dimensions:
      typeof p.dimensions === 'string' || p.dimensions == null
        ? p.dimensions
        : JSON.stringify(p.dimensions),
    maxWeight: num(p.weightCapacity),
    cost: num(p.costPerUnit),
    reusable: p.isReturnable,
    recyclable: p.recyclable,
    status: p.status,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

export function packagingTypeIn(body: any, creating: boolean) {
  const data = defined({
    packagingCode: text(body?.code),
    packagingName: text(body?.name),
    category: text(body?.type),
    material: text(body?.material),
    dimensions: body?.dimensions === undefined ? undefined : (body.dimensions ?? Prisma.DbNull),
    weightCapacity: decimal(body?.maxWeight, 'maxWeight'),
    costPerUnit: decimal(body?.cost, 'cost'),
    isReturnable: bool(body?.reusable),
    recyclable: bool(body?.recyclable),
    status: text(body?.status),
  });
  if (data.status !== undefined) (data as any).isActive = data.status !== 'Inactive';
  if (!creating) return data;
  if (!data.packagingCode || !data.packagingName)
    throw new BadRequestException('code and name are required');
  return {
    category: 'Box',
    ...data,
    packagingCode: data.packagingCode,
    packagingName: data.packagingName,
  };
}

// Carrier rates and contracts (read-only screens)
type RateRow = Prisma.CarrierRateGetPayload<{ include: { carrier: true } }>;
type ContractRow = Prisma.CarrierContractGetPayload<{ include: { carrier: true } }>;

export function carrierRateOut(r: RateRow) {
  return {
    id: r.id,
    rateCode: r.rateCode,
    carrier: r.carrier?.carrierName ?? '',
    serviceType: r.serviceType ?? 'standard',
    zone: r.destinationZone ?? r.originZone ?? '',
    origin: r.originCity ?? r.originZone ?? '',
    destination: r.destinationCity ?? r.destinationZone ?? '',
    baseRate: num(r.baseRate),
    perKgRate: num(r.ratePerKg),
    fuelSurcharge: num(r.fuelSurchargePercent),
    minWeight: num(r.weightFrom),
    maxWeight: num(r.weightTo),
    effectiveFrom: r.effectiveFrom,
    effectiveTo: r.effectiveTo,
    currency: r.currency,
    isActive: r.isActive && r.status === 'active',
    lastUpdated: r.updatedAt,
  };
}

export function carrierContractOut(c: ContractRow) {
  return {
    id: c.id,
    contractNo: c.contractCode,
    name: c.contractName,
    carrier: c.carrier?.carrierName ?? '',
    type: c.contractType,
    startDate: c.startDate,
    endDate: c.endDate,
    value: num(c.minimumGuarantee),
    status: c.status,
    sla: c.slaTerms ? JSON.stringify(c.slaTerms) : '',
    renewalStatus: c.autoRenew ? 'Auto-Renew' : 'Manual',
  };
}
