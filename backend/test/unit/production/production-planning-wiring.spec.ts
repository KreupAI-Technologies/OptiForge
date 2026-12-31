import { BadRequestException } from '@nestjs/common';
import {
  computeMaterialRequirements,
  mrpSupplyType,
  shortageSeverity,
} from '../../../src/modules/production/services/mrp-engine';
import { resequence } from '../../../src/modules/production/services/schedule-sequencing';
import { DieToolAssetService } from '../../../src/modules/production/services/die-tool-asset.service';

describe('GAP-23 production planning wiring', () => {
  describe('computeMaterialRequirements', () => {
    const day = (d: number) => new Date(Date.UTC(2026, 0, d));
    const line = (itemId: string, quantity: number) => ({
      itemId,
      itemCode: itemId.toUpperCase(),
      itemName: itemId,
      uom: 'Pcs',
      quantity,
      unitCost: 2,
    });

    it('explodes open orders through their BOM lines and nets free stock', () => {
      const reqs = computeMaterialRequirements(
        [
          {
            workOrderId: 'wo1',
            workOrderNumber: 'WO-1',
            itemId: 'fg',
            itemCode: 'FG',
            remainingQuantity: 10,
            requiredDate: day(10),
            bomQuantity: 2,
            lines: [line('a', 4), line('b', 1)],
          },
          {
            workOrderId: 'wo2',
            workOrderNumber: 'WO-2',
            itemId: 'fg',
            itemCode: 'FG',
            remainingQuantity: 4,
            requiredDate: day(5),
            bomQuantity: 1,
            lines: [line('a', 1)],
          },
        ],
        new Map([['a', 15]]),
        { safetyStock: new Map([['b', 2]]) },
      );
      const a = reqs.find((r) => r.itemId === 'a')!;
      const b = reqs.find((r) => r.itemId === 'b')!;
      expect(a.grossRequirement).toBe(24); // 10/2*4 + 4*1
      expect(a.onHand).toBe(15);
      expect(a.netRequirement).toBe(9);
      expect(a.requiredDate).toEqual(day(5));
      expect(a.pegging.map((p) => p.workOrderId)).toEqual(['WO-1', 'WO-2']);
      expect(b.grossRequirement).toBe(5);
      expect(b.netRequirement).toBe(7); // 5 + safety 2 - 0 on hand
    });

    it('nets scheduled receipts and keeps the BOM line supply type', () => {
      const [a] = computeMaterialRequirements(
        [
          {
            workOrderId: 'w',
            workOrderNumber: 'W',
            itemId: 'fg',
            itemCode: 'FG',
            remainingQuantity: 10,
            requiredDate: day(1),
            bomQuantity: 1,
            lines: [{ ...line('a', 10), supplyType: 'Manufacture' }],
          },
        ],
        new Map([['a', 30]]),
        { scheduledReceipts: new Map([['a', 50]]) },
      );
      expect(a.scheduledReceipts).toBe(50);
      expect(a.netRequirement).toBe(20); // 100 - 30 on hand - 50 firmed
      expect(a.supplyType).toBe('production');
      expect(mrpSupplyType('Customer Provided')).toBe('customer_provided');
      expect(mrpSupplyType('Transfer')).toBe('transfer');
      expect(mrpSupplyType(undefined)).toBe('purchase');
    });

    const wo = (n: string, qty: number, date: Date, lines: any[]) => ({
      workOrderId: n,
      workOrderNumber: n,
      itemId: 'fg',
      itemCode: 'FG',
      remainingQuantity: qty,
      requiredDate: date,
      bomQuantity: 1,
      lines,
    });

    it('nets only receipts due by the demand date and reports late supply as reschedule-in', () => {
      const [a] = computeMaterialRequirements(
        [wo('WO-1', 10, day(5), [line('a', 1)]), wo('WO-2', 10, day(20), [line('a', 1)])],
        new Map([['a', 2]]),
        {
          scheduledReceipts: new Map([
            [
              'a',
              [
                { quantity: 5, dueDate: day(3), orderType: 'purchase' },
                { quantity: 30, dueDate: day(15), orderType: 'purchase' },
              ],
            ],
          ]),
        },
      );
      // Day 5 needs 10: 2 on hand + 5 due day 3; 3 short (the day-15 order is late).
      // Day 20 needs 10: covered by the day-15 order, which still has 20 left.
      expect(a.shortageQuantity).toBe(3);
      expect(a.shortageDate).toEqual(day(5));
      expect(a.netRequirement).toBe(3);
      expect(a.lateReceipts).toBe(3); // pull 3 of the day-15 order in
      expect(a.plannedOrderQuantity).toBe(0); // nothing new to buy
      expect(a.scheduledReceipts).toBe(32); // 5 + 10 on time, 17 surplus
    });

    it('leaves a shortage and an order for supply due after the horizon of need', () => {
      const [a] = computeMaterialRequirements([wo('WO-1', 10, day(2), [line('a', 1)])], new Map(), {
        scheduledReceipts: new Map([
          ['a', [{ quantity: 4, dueDate: day(40), orderType: 'purchase' }]],
        ]),
      });
      expect(a.shortageQuantity).toBe(10);
      expect(a.lateReceipts).toBe(4);
      expect(a.plannedOrderQuantity).toBe(6);
    });

    it('keeps lines with different supply types apart, whichever comes first', () => {
      for (const first of ['Customer Provided', 'Purchase']) {
        const second = first === 'Purchase' ? 'Customer Provided' : 'Purchase';
        const reqs = computeMaterialRequirements(
          [
            wo('WO-1', 4, day(3), [{ ...line('a', 1), supplyType: first }]),
            wo('WO-2', 6, day(4), [{ ...line('a', 1), supplyType: second }]),
          ],
          new Map(),
          {
            scheduledReceipts: new Map([
              ['a', [{ quantity: 100, dueDate: day(1), orderType: 'production' }]],
            ]),
          },
        );
        const purchase = reqs.find((r) => r.supplyType === 'purchase')!;
        const customer = reqs.find((r) => r.supplyType === 'customer_provided')!;
        expect(reqs).toHaveLength(2);
        // A production receipt covers neither a purchased nor a customer-provided line.
        expect(purchase.plannedOrderQuantity).toBe(first === 'Purchase' ? 4 : 6);
        expect(customer.shortageQuantity).toBe(first === 'Purchase' ? 6 : 4);
      }
    });

    it('uses on-time receipts of the same supply type before shared stock', () => {
      const reqs = computeMaterialRequirements(
        [
          wo('WO-1', 5, day(4), [{ ...line('a', 1), supplyType: 'Purchase' }]),
          wo('WO-2', 5, day(11), [{ ...line('a', 1), supplyType: 'Customer Provided' }]),
        ],
        new Map([['a', 5]]),
        {
          scheduledReceipts: new Map([
            ['a', [{ quantity: 5, dueDate: day(1), orderType: 'purchase' }]],
          ]),
        },
      );
      const purchase = reqs.find((r) => r.supplyType === 'purchase')!;
      const customer = reqs.find((r) => r.supplyType === 'customer_provided')!;
      // The purchase receipt covers the purchased line; stock is left for the customer-provided one.
      expect(purchase.scheduledReceipts).toBe(5);
      expect(purchase.shortageQuantity).toBe(0);
      expect(customer.onHand).toBe(5);
      expect(customer.shortageQuantity).toBe(0);
      expect(reqs.every((r) => r.plannedOrderQuantity === 0)).toBe(true);
    });

    it('skips orders with nothing left to produce', () => {
      const reqs = computeMaterialRequirements(
        [
          {
            workOrderId: 'w',
            workOrderNumber: 'W',
            itemId: 'fg',
            itemCode: 'FG',
            remainingQuantity: 0,
            requiredDate: day(1),
            bomQuantity: 1,
            lines: [line('a', 1)],
          },
        ],
        new Map(),
      );
      expect(reqs).toEqual([]);
    });

    it('grades shortage severity by days to need', () => {
      const now = day(1);
      expect(shortageSeverity(day(2), now)).toBe('critical');
      expect(shortageSeverity(day(7), now)).toBe('high');
      expect(shortageSeverity(day(20), now)).toBe('medium');
      expect(shortageSeverity(day(30), now)).toBe('low');
    });
  });

  describe('resequence', () => {
    it('orders each resource by shortest processing time and improves average completion', () => {
      const start = new Date('2026-01-01T00:00:00Z');
      const items = [
        {
          id: 'long',
          resourceId: 'r1',
          duration: 5,
          startTime: '2026-01-01T00:00:00Z',
          endTime: '2026-01-01T05:00:00Z',
        },
        {
          id: 'short',
          resourceId: 'r1',
          duration: 1,
          startTime: '2026-01-01T05:00:00Z',
          endTime: '2026-01-01T06:00:00Z',
        },
      ];
      const out = resequence(items, start, 'spt');
      expect(out.items.map((i) => i.id)).toEqual(['short', 'long']);
      expect(out.items[1].endTime).toBe('2026-01-01T06:00:00.000Z');
      expect(out.after.averageCompletionHours).toBeLessThan(out.before.averageCompletionHours);
    });

    it('runs work centres side by side when the items name no resource id', () => {
      const start = new Date('2026-01-01T00:00:00Z');
      const out = resequence(
        [
          { id: 'cut', workCenter: 'WC-CUT', duration: 4 },
          { id: 'paint', workCenter: 'WC-PAINT', duration: 2 },
        ],
        start,
      );
      expect(out.items.map((i) => i.startTime)).toEqual(Array(2).fill(start.toISOString()));
    });
  });

  describe('DieToolAssetService issue / return', () => {
    const make = (tool: any) => {
      const repo: any = {
        findOne: jest.fn().mockResolvedValue(tool),
        save: jest.fn().mockImplementation(async (e) => e),
      };
      return new DieToolAssetService(repo);
    };

    it('issues an available tool to a work order', async () => {
      const svc = make({
        id: '1',
        assetCode: 'D-1',
        status: 'Available',
        lifeUsed: 0,
        maxLife: 100,
      });
      const out = await svc.issue('1', { workOrder: 'WO-1' });
      expect(out.status).toBe('Issued');
      expect(out.currentWorkOrder).toBe('WO-1');
    });

    it('refuses to issue a tool that is not available', async () => {
      const svc = make({ id: '1', assetCode: 'D-1', status: 'Issued' });
      await expect(svc.issue('1', { workOrder: 'WO-1' })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('adds cycles on return and retires a tool at end of life', async () => {
      const svc = make({
        id: '1',
        assetCode: 'D-1',
        status: 'Issued',
        lifeUsed: 90,
        maxLife: 100,
        currentWorkOrder: 'WO-1',
      });
      const out = await svc.returnTool('1', { cyclesUsed: 10 });
      expect(out.lifeUsed).toBe(100);
      expect(out.status).toBe('Retired');
      expect(out.currentWorkOrder).toBeNull();
    });

    it('sends a damaged tool to maintenance', async () => {
      const svc = make({ id: '1', assetCode: 'D-1', status: 'Issued', lifeUsed: 0, maxLife: 100 });
      const out = await svc.returnTool('1', { cyclesUsed: 5, condition: 'damaged' });
      expect(out.status).toBe('Maintenance');
    });
  });
});
