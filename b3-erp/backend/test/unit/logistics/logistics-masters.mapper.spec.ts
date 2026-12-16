import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { TenantContext } from '../../../src/common/tenancy';
import {
  carrierRateOut,
  packagingTypeIn,
  packagingTypeOut,
  portIn,
  portOut,
  requireCompany,
} from '../../../src/modules/logistics/mappers/logistics-masters.mapper';
import { contractView } from '../../../src/modules/logistics/services/carrier-contract.service';

describe('logistics master mappers', () => {
  it('maps the port screen shape onto the Port model and back', () => {
    const data = portIn(
      {
        code: 'NSA',
        name: 'Nhava Sheva',
        portCode: 'INNSA',
        type: 'Seaport',
        country: 'India',
        facilities: ['CFS'],
        customsAvailable: true,
        status: 'Inactive',
      },
      true,
    ) as any;
    expect(data).toMatchObject({
      portCode: 'NSA',
      portName: 'Nhava Sheva',
      unlocode: 'INNSA',
      portType: 'Seaport',
      country: 'India',
      city: '',
      facilities: ['CFS'],
      customsAvailable: true,
      status: 'Inactive',
      isActive: false,
    });
    const out = portOut({
      ...data,
      id: 'p1',
      state: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as any);
    expect(out).toMatchObject({
      id: 'p1',
      code: 'NSA',
      name: 'Nhava Sheva',
      portCode: 'INNSA',
      type: 'Seaport',
      customsAvailable: true,
    });
  });

  it('requires code and name on create, and only sends given fields on update', () => {
    expect(() => portIn({ name: 'x' }, true)).toThrow(BadRequestException);
    expect(portIn({ city: 'Mumbai' }, false)).toEqual({ city: 'Mumbai' });
    expect(() => portIn({ code: 'A', name: 'B', facilities: 'CFS' }, true)).toThrow(
      BadRequestException,
    );
  });

  it('maps packaging types, numbers included', () => {
    const data = packagingTypeIn(
      {
        code: 'BX1',
        name: 'Box',
        maxWeight: '25',
        cost: 12.5,
        reusable: true,
        dimensions: '40x30x20',
      },
      true,
    ) as any;
    expect(data).toMatchObject({
      packagingCode: 'BX1',
      packagingName: 'Box',
      category: 'Box',
      weightCapacity: 25,
      costPerUnit: 12.5,
      isReturnable: true,
      dimensions: '40x30x20',
    });
    expect(() => packagingTypeIn({ code: 'a', name: 'b', cost: 'cheap' }, true)).toThrow(
      BadRequestException,
    );
    const out = packagingTypeOut({
      ...data,
      id: 't1',
      material: null,
      recyclable: false,
      status: 'Active',
      weightCapacity: new Prisma.Decimal(25),
      costPerUnit: new Prisma.Decimal('12.5'),
      createdAt: new Date(),
      updatedAt: new Date(),
    } as any);
    expect(out).toMatchObject({
      code: 'BX1',
      type: 'Box',
      maxWeight: 25,
      cost: 12.5,
      reusable: true,
      dimensions: '40x30x20',
    });
  });

  it('flattens carrier rates and contracts with the carrier name', () => {
    const carrier = { carrierName: 'BlueDart' };
    expect(
      carrierRateOut({
        id: 'r',
        rateCode: 'R1',
        carrier,
        serviceType: 'express',
        originCity: 'Pune',
        destinationCity: 'Delhi',
        baseRate: new Prisma.Decimal(100),
        ratePerKg: new Prisma.Decimal(5),
        currency: 'INR',
        isActive: true,
        status: 'active',
        updatedAt: new Date(),
      } as any),
    ).toMatchObject({
      carrier: 'BlueDart',
      serviceType: 'express',
      origin: 'Pune',
      destination: 'Delhi',
      baseRate: 100,
      perKgRate: 5,
      isActive: true,
    });
    expect(
      contractView(
        {
          id: 'c',
          contractCode: 'C1',
          contractName: 'Annual',
          carrier,
          contractType: 'annual',
          autoRenew: true,
          status: 'active',
          minimumGuarantee: null,
          slaTerms: { text: '98% on time' },
          startDate: new Date('2026-01-01T00:00:00Z'),
          endDate: new Date('2027-01-31T00:00:00Z'),
          approvedAt: null,
        } as any,
        new Date('2026-12-16T00:00:00Z'),
      ),
    ).toMatchObject({
      contractNo: 'C1',
      carrier: 'BlueDart',
      type: 'annual',
      renewalStatus: 'Auto-Renew',
      value: 0,
      sla: '98% on time',
      startDate: '2026-01-01',
      expiring: true,
      daysToExpiry: 46,
      reviewDue: false,
    });
  });

  it('refuses to create master data without a company', () => {
    expect(() =>
      TenantContext.run({ companyId: null, isSystemAdmin: true }, requireCompany),
    ).toThrow(BadRequestException);
    expect(TenantContext.run({ companyId: 'c1', isSystemAdmin: false }, requireCompany)).toBe('c1');
  });
});
