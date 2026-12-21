import 'reflect-metadata';
import { NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { Customer } from '../../src/modules/core/entities/customer.entity';
import { Discount } from '../../src/modules/sales/entities/discount.entity';
import { PriceListItem } from '../../src/modules/sales/entities/price-list-item.entity';
import { Promotion } from '../../src/modules/sales/entities/promotion.entity';
import { SpecialPrice } from '../../src/modules/sales/entities/special-price.entity';
import { PricingService } from '../../src/modules/sales/services/pricing.service';

/**
 * Sales pricing from the real price list, special prices, volume discounts
 * and promotions (it used a hard-coded list and a hash-based customer
 * discount). Set TENANT_TEST_DATABASE_URL to run it.
 */
const url = process.env.TENANT_TEST_DATABASE_URL;
const describePg = url ? describe : describe.skip;

describePg('Sales PricingService on a real PostgreSQL', () => {
  let ds: DataSource;
  let service: PricingService;
  let customerId: string;
  const day = (d: string) => new Date(`${d}T12:00:00Z`);

  beforeAll(async () => {
    ds = new DataSource({
      type: 'postgres',
      url,
      entities: [Customer, PriceListItem, SpecialPrice, Discount, Promotion],
      synchronize: true,
      dropSchema: true,
    });
    await ds.initialize();
    await ds.query(`
      DO $$ DECLARE r record; BEGIN
        FOR r IN SELECT conrelid::regclass AS t, conname FROM pg_constraint
                  WHERE contype = 'f' AND connamespace = 'public'::regnamespace LOOP
          EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.t, r.conname);
        END LOOP;
      END $$;`);
    const config = { get: (_k: string, d?: unknown) => d } as unknown as ConfigService;
    service = new PricingService(
      ds.getRepository(PriceListItem),
      ds.getRepository(SpecialPrice),
      ds.getRepository(Discount),
      ds.getRepository(Promotion),
      ds.getRepository(Customer),
      config,
    );

    customerId = (
      await ds
        .getRepository(Customer)
        .save({ customerCode: 'C-ACME', customerName: 'Acme Hotels' } as any)
    ).id;
    await ds.getRepository(PriceListItem).save([
      {
        productCode: 'OVEN',
        productName: 'Oven',
        category: 'Cooking',
        basePrice: 1000,
        currentPrice: 1000,
        effectiveFrom: day('2026-01-01'),
        status: 'active',
      },
      {
        productCode: 'OVEN',
        productName: 'Oven',
        category: 'Cooking',
        basePrice: 900,
        currentPrice: 900,
        effectiveFrom: day('2025-01-01'),
        status: 'active',
      },
      {
        productCode: 'SINK',
        productName: 'Sink',
        category: 'Wash',
        basePrice: 200,
        currentPrice: 200,
        effectiveFrom: day('2026-01-01'),
        status: 'active',
      },
      {
        productCode: 'GONE',
        productName: 'Old',
        basePrice: 5,
        currentPrice: 5,
        status: 'inactive',
      },
    ] as any);
    await ds.getRepository(SpecialPrice).save({
      customerName: 'Acme Hotels',
      productCode: 'OVEN',
      productName: 'Oven',
      standardPrice: 1000,
      specialPrice: 850,
      discountPercent: 15,
      minOrderQty: 1,
      validFrom: day('2026-01-01'),
      validTo: day('2026-12-31'),
      status: 'active',
      contractRef: 'K-7',
    } as any);
    await ds.getRepository(Discount).save([
      {
        code: 'V10',
        name: '10+ units',
        type: 'percentage',
        value: 5,
        minQuantity: 10,
        applicableProducts: ['OVEN'],
        status: 'active',
      },
      {
        code: 'V50',
        name: '50+ units',
        type: 'percentage',
        value: 10,
        minQuantity: 50,
        applicableProducts: [],
        status: 'active',
      },
      {
        code: 'FX',
        name: 'Sink 4+ fixed',
        type: 'fixed',
        value: 100,
        minQuantity: 4,
        applicableProducts: ['SINK'],
        status: 'active',
      },
      {
        code: 'OLD',
        name: 'expired',
        type: 'percentage',
        value: 50,
        minQuantity: 1,
        validTo: day('2025-12-31'),
        status: 'active',
      },
    ] as any);
    await ds.getRepository(Promotion).save([
      {
        name: 'Diwali',
        code: 'D',
        discountType: 'percentage',
        discountValue: 10,
        category: 'Cooking',
        applicableProducts: [],
        startDate: day('2026-10-01'),
        endDate: day('2026-11-15'),
        status: 'active',
      },
      {
        name: 'Wash week',
        code: 'W',
        discountType: 'fixed',
        discountValue: 100,
        category: 'Wash',
        applicableProducts: [],
        startDate: day('2026-10-01'),
        endDate: day('2026-11-15'),
        status: 'scheduled',
      },
    ] as any);
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  it('uses the newest active list price', async () => {
    const p = await service.calculatePrice('OVEN', 1, '', day('2026-06-01'));
    expect(p.basePrice).toBe(1000);
    expect(p.finalPrice).toBe(1000);
    // A quote dated before the 2026 increase gets the 2025 list price.
    expect((await service.calculatePrice('OVEN', 1, '', day('2025-06-01'))).basePrice).toBe(900);
    await expect(service.calculatePrice('GONE', 1, '', day('2026-06-01'))).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('applies the customer special price, by customer id or name, and nothing for others', async () => {
    const byId = await service.calculatePrice('OVEN', 1, customerId, day('2026-06-01'));
    expect(byId.finalPrice).toBe(850);
    expect(byId.customerCategoryDiscount).toBe(150);
    expect(
      (await service.calculatePrice('OVEN', 1, 'Acme Hotels', day('2026-06-01'))).finalPrice,
    ).toBe(850);
    // Two different unknown customers get the same price (no hash discount).
    const a = await service.calculatePrice('OVEN', 1, 'cust-a', day('2026-06-01'));
    const b = await service.calculatePrice('OVEN', 1, 'cust-zz', day('2026-06-01'));
    expect(a.finalPrice).toBe(1000);
    expect(b.finalPrice).toBe(1000);
  });

  it('applies the best qualifying volume discount, then promotions', async () => {
    const p = await service.calculatePrice('OVEN', 60, '', day('2026-10-10'));
    // 1000 -10% volume = 900, -10% Diwali = 810
    expect(p.quantityBreakDiscount).toBe(100);
    expect(p.promotionalDiscount).toBe(90);
    expect(p.finalPrice).toBe(810);
    const sink = await service.calculatePrice('SINK', 2, '', day('2026-10-10'));
    expect(sink.finalPrice).toBe(150); // 100 off the line of 2
  });

  it('lists quantity breaks and live promotions from the tables', async () => {
    const breaks = await service.getQuantityBreaks('OVEN');
    expect(breaks.map((b) => [b.minQuantity, b.discountPercentage])).toEqual([
      [10, 5],
      [50, 10],
    ]);
    // A fixed discount is spread over the quantity, as calculatePrice does:
    // 100 off from 4 units is 25 per unit (175), not 100 per unit.
    const sinkBreak = (await service.getQuantityBreaks('SINK', day('2026-06-01')))[0];
    expect(sinkBreak).toMatchObject({
      minQuantity: 4,
      pricePerUnit: 175,
      discountPercentage: 12.5,
    });
    expect((await service.calculatePrice('SINK', 4, '', day('2026-06-01'))).finalPrice).toBe(175);
    expect(
      (await service.getActivePromotions(day('2026-10-10'), 'OVEN')).map((p) => p.name),
    ).toEqual(['Diwali']);
    expect(await service.getActivePromotions(day('2026-06-01'))).toEqual([]);
  });

  it('prices a quote and validates margin against the configured minimum', async () => {
    const q = await service.getQuotePrice(
      [
        { itemId: 'OVEN', quantity: 1 },
        { itemId: 'SINK', quantity: 1 },
      ],
      customerId,
      day('2026-06-01'),
    );
    expect(q.subtotal).toBe(1200);
    expect(q.total).toBe(1050);
    expect((await service.validateMargin(100, 90)).isValid).toBe(false);
    expect((await service.validateMargin(100, 80)).isValid).toBe(true);
  });
});
