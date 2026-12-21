/**
 * The BOM edit screen saves through BOMService.replaceComponents: only a
 * draft BOM changes, the old lines go, the new ones carry the BOM id, and the
 * material cost is rolled up again from them.
 */
import { BOMService, bomItemType } from '../../../src/modules/production/services/bom.service';
import { BOMStatus } from '../../../src/modules/production/entities/bom.entity';
import { BOMItem, BOMItemType } from '../../../src/modules/production/entities/bom-item.entity';

function setup(status: BOMStatus) {
  const bom: any = {
    id: 'b1',
    bomCode: 'BOM-2026-0001',
    status,
    quantity: 2,
    materialCost: 100,
    totalCost: 130,
  };
  const itemRepo = {
    delete: jest.fn(async () => ({})),
    save: jest.fn(async (rows: any[]) => rows),
    create: jest.fn((x: object) => ({ ...x })),
  };
  const bomRepoTx = {
    findOne: jest.fn(async () => bom),
    save: jest.fn(async (x: any) => x),
  };
  const em = { getRepository: (e: unknown) => (e === BOMItem ? itemRepo : bomRepoTx) };
  const bomRepository: any = {
    manager: { transaction: async (fn: (m: unknown) => Promise<void>) => fn(em) },
    findOne: jest.fn(async () => ({ ...bom, items: [] })),
  };
  const itemMaster: any = {
    createQueryBuilder: () => ({
      where: () => ({
        getMany: async () => [{ id: 'item-uuid', itemCode: 'RM-1', itemName: 'Steel' }],
      }),
    }),
  };
  const svc = new BOMService(bomRepository, itemRepo as any, itemMaster, {} as any, {} as any);
  return { svc, bom, itemRepo };
}

describe('BOMService.replaceComponents', () => {
  it('replaces the lines of a draft BOM and rolls up the cost', async () => {
    const { svc, bom, itemRepo } = setup(BOMStatus.DRAFT);
    await svc.replaceComponents('b1', [
      {
        itemCode: 'RM-1',
        itemName: 'Steel',
        quantity: 2,
        unitCost: 10,
        scrapPercentage: 10,
        itemType: 'raw_material',
      },
      {
        itemCode: 'SA-1',
        itemName: 'Frame',
        quantity: 1,
        unitCost: 50,
        level: 2,
        itemType: 'Sub-Assembly',
        makeOrBuy: 'make',
      },
    ]);
    expect(itemRepo.delete).toHaveBeenCalledWith({ bomId: 'b1' });
    const rows = (itemRepo.save.mock.calls[0] as any[])[0] as any[];
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      bomId: 'b1',
      itemId: 'item-uuid',
      itemType: BOMItemType.COMPONENT,
      sequenceNumber: 1,
    });
    expect(rows[1]).toMatchObject({
      itemType: BOMItemType.SUB_ASSEMBLY,
      level: 2,
      supplyType: 'Manufacture',
    });
    // 2 x 1.1 x 10 + 1 x 50 = 72; the 30 of other costs stays.
    expect(bom.materialCost).toBeCloseTo(72);
    expect(bom.totalCost).toBeCloseTo(102);
    expect(bom.costPerUnit).toBeCloseTo(51);
  });

  it('refuses a BOM that is not a draft', async () => {
    const { svc, itemRepo } = setup(BOMStatus.ACTIVE);
    await expect(
      svc.replaceComponents('b1', [{ itemCode: 'RM-1', itemName: 'Steel', quantity: 1 }]),
    ).rejects.toThrow(/only a draft/);
    expect(itemRepo.delete).not.toHaveBeenCalled();
  });

  it('refuses an empty list or a zero quantity', async () => {
    const { svc } = setup(BOMStatus.DRAFT);
    await expect(svc.replaceComponents('b1', [])).rejects.toThrow(/at least one/);
    await expect(
      svc.replaceComponents('b1', [{ itemCode: 'X', itemName: 'X', quantity: 0 }]),
    ).rejects.toThrow(/quantity/);
  });

  it('maps screen item types onto the BOM enum', () => {
    expect(bomItemType('assembly')).toBe(BOMItemType.SUB_ASSEMBLY);
    expect(bomItemType('semi_finished')).toBe(BOMItemType.SUB_ASSEMBLY);
    expect(bomItemType('Consumable')).toBe(BOMItemType.CONSUMABLE);
    expect(bomItemType('raw_material')).toBe(BOMItemType.COMPONENT);
    expect(bomItemType(undefined)).toBe(BOMItemType.COMPONENT);
  });
});
