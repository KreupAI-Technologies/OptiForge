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
            workOrderId: 'wo1', workOrderNumber: 'WO-1', itemId: 'fg', itemCode: 'FG',
            remainingQuantity: 10, requiredDate: day(10), bomQuantity: 2,
            lines: [line('a', 4), line('b', 1)],
          },
          {
            workOrderId: 'wo2', workOrderNumber: 'WO-2', itemId: 'fg', itemCode: 'FG',
            remainingQuantity: 4, requiredDate: day(5), bomQuantity: 1,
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
        [{
          workOrderId: 'w', workOrderNumber: 'W', itemId: 'fg', itemCode: 'FG', remainingQuantity: 10, requiredDate: day(1), bomQuantity: 1,
          lines: [{ ...line('a', 10), supplyType: 'Manufacture' }],
        }],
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

    it('skips orders with nothing left to produce', () => {
      const reqs = computeMaterialRequirements(
        [{ workOrderId: 'w', workOrderNumber: 'W', itemId: 'fg', itemCode: 'FG', remainingQuantity: 0, requiredDate: day(1), bomQuantity: 1, lines: [line('a', 1)] }],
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
        { id: 'long', resourceId: 'r1', duration: 5, startTime: '2026-01-01T00:00:00Z', endTime: '2026-01-01T05:00:00Z' },
        { id: 'short', resourceId: 'r1', duration: 1, startTime: '2026-01-01T05:00:00Z', endTime: '2026-01-01T06:00:00Z' },
      ];
      const out = resequence(items, start, 'spt');
      expect(out.items.map((i) => i.id)).toEqual(['short', 'long']);
      expect(out.items[1].endTime).toBe('2026-01-01T06:00:00.000Z');
      expect(out.after.averageCompletionHours).toBeLessThan(out.before.averageCompletionHours);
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
      const svc = make({ id: '1', assetCode: 'D-1', status: 'Available', lifeUsed: 0, maxLife: 100 });
      const out = await svc.issue('1', { workOrder: 'WO-1' });
      expect(out.status).toBe('Issued');
      expect(out.currentWorkOrder).toBe('WO-1');
    });

    it('refuses to issue a tool that is not available', async () => {
      const svc = make({ id: '1', assetCode: 'D-1', status: 'Issued' });
      await expect(svc.issue('1', { workOrder: 'WO-1' })).rejects.toBeInstanceOf(BadRequestException);
    });

    it('adds cycles on return and retires a tool at end of life', async () => {
      const svc = make({ id: '1', assetCode: 'D-1', status: 'Issued', lifeUsed: 90, maxLife: 100, currentWorkOrder: 'WO-1' });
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
