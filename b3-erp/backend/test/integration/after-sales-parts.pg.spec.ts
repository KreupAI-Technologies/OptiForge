import 'reflect-metadata';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { KnowledgeBase } from '../../src/modules/after-sales-service/entities/knowledge-base.entity';
import { PartsMovement } from '../../src/modules/after-sales-service/entities/parts-movement.entity';
import { SparePart } from '../../src/modules/after-sales-service/entities/spare-part.entity';
import { AfterSalesService } from '../../src/modules/after-sales-service/services/after-sales.service';
import { PartsMovementService } from '../../src/modules/after-sales-service/services/parts-movement.service';

/**
 * Spare-part orders become real requisitions, and the parts pages read and
 * write as_parts_movement (they used to be a random SP-ORD id and three
 * hard-coded lists). Set TENANT_TEST_DATABASE_URL to run it.
 */
const url = process.env.TENANT_TEST_DATABASE_URL;
const describePg = url ? describe : describe.skip;

describePg('After-sales spare parts on a real PostgreSQL', () => {
  let ds: DataSource;
  let parts: PartsMovementService;
  let afterSales: AfterSalesService;
  let compressor: SparePart;

  beforeAll(async () => {
    ds = new DataSource({
      type: 'postgres',
      url,
      entities: [SparePart, KnowledgeBase, PartsMovement],
      synchronize: true,
      dropSchema: true,
    });
    await ds.initialize();
    parts = new PartsMovementService(ds.getRepository(PartsMovement));
    // Inventory holds 3 of the compressor's linked item.
    const stock = {
      onHand: async (ids: string[]) => new Map(ids.map((id) => [id, id === 'item-cmp' ? 3 : 0])),
    };
    afterSales = new AfterSalesService(ds.getRepository(SparePart), parts, stock as any);
    compressor = await ds.getRepository(SparePart).save({
      partNumber: 'CMP-4500',
      name: 'Compressor 4.5T',
      price: 18000,
      stockLevel: 99,
      itemId: 'item-cmp',
      itemCode: 'CMP-4500',
      leadTimeDays: 7,
    } as any);
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  it('starts empty instead of serving sample records', async () => {
    expect(await parts.getRequisitions()).toEqual([]);
    expect(await parts.getConsumptions()).toEqual([]);
    expect(await parts.getReturns()).toEqual([]);
  });

  it('turns a spare-part order into a numbered requisition with stock and back-order split', async () => {
    const order = await afterSales.orderSparePart(
      { partId: compressor.id, quantity: 5, customerId: 'cust-1', customerName: 'Sharma Kitchens' },
      'svc.agent',
    );
    expect(order.orderNumber).toMatch(/^SPR-\d{6}-00001$/);
    expect(order).toMatchObject({
      quantity: 5,
      fromStock: 3,
      backorder: 2,
      totalAmount: 90000,
      status: 'submitted',
    });
    expect(new Date(order.estimatedDelivery).getTime()).toBeGreaterThan(
      Date.now() + 6 * 86_400_000,
    );

    const [req] = await parts.getRequisitions();
    expect(req).toMatchObject({
      id: order.orderId,
      requisitionNumber: order.orderNumber,
      customerName: 'Sharma Kitchens',
      customerId: 'cust-1',
      requestedBy: 'svc.agent',
      totalItems: 1,
      totalValue: 90000,
    });
    expect(req.items[0]).toMatchObject({
      partNumber: 'CMP-4500',
      requestedQuantity: 5,
      backorder: 2,
    });

    // Fully in stock: delivered now, nothing back-ordered.
    const small = await afterSales.orderSparePart({
      partId: compressor.id,
      quantity: 1,
      customerId: 'cust-2',
    });
    expect(small).toMatchObject({ fromStock: 1, backorder: 0 });
    expect(small.orderNumber).toMatch(/-00002$/);
  });

  it('refuses bad orders without recording anything', async () => {
    const before = (await parts.getRequisitions()).length;
    await expect(
      afterSales.orderSparePart({ partId: compressor.id, quantity: 0, customerId: 'c' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      afterSales.orderSparePart({ partId: compressor.id, quantity: 1.5, customerId: 'c' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      afterSales.orderSparePart({
        partId: '00000000-0000-0000-0000-000000000000',
        quantity: 1,
        customerId: 'c',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect((await parts.getRequisitions()).length).toBe(before);
  });

  it('updates a record by id or number, keeping its identity and recomputing totals', async () => {
    const [latest] = await parts.getRequisitions();
    const updated = await parts.update(
      'requisition',
      latest.requisitionNumber,
      {
        status: latest.status,
        approvedBy: 'Ops',
        stockEntryId: 'forged',
        justification: 'Urgent breakdown',
        requisitionNumber: 'HACKED',
        id: 'other',
        items: [
          { partNumber: 'X', totalCost: 100 },
          { partNumber: 'Y', totalCost: 50.5 },
        ],
      },
      'ops.manager',
    );
    expect(updated).toMatchObject({
      id: latest.id,
      requisitionNumber: latest.requisitionNumber,
      status: 'submitted',
      justification: 'Urgent breakdown',
      totalItems: 2,
      totalValue: 150.5,
      updatedBy: 'ops.manager',
    });
    // Approval and stock-issue fields are the workflow's, not the edit form's.
    expect(updated.approvedBy).toBeUndefined();
    expect(updated.stockEntryId).toBeUndefined();
    await expect(
      parts.update('requisition', latest.id, { status: 'delivered' }),
    ).rejects.toThrow(/approve, reject or issue/);
    await expect(parts.update('requisition', 'SPR-000000-99999', {})).rejects.toBeInstanceOf(
      NotFoundException,
    );
    // A consumption id can't be updated through the requisition list.
    const c = await parts.create('consumption', { consumedBy: 'Tech', items: [] });
    expect(c.consumptionId).toMatch(/^SPC-/);
    await expect(parts.update('requisition', c.id, {})).rejects.toBeInstanceOf(NotFoundException);
  });
});
