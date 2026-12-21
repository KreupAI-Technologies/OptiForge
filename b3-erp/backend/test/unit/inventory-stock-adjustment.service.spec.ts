import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { StockAdjustmentService } from '../../src/modules/inventory/services/stock-adjustment.service';
import {
  StockAdjustment,
  StockAdjustmentLine,
  AdjustmentStatus,
} from '../../src/modules/inventory/entities/stock-adjustment.entity';
import { StockBalance } from '../../src/modules/inventory/entities/stock-balance.entity';
import { StockEntryService } from '../../src/modules/inventory/services/stock-entry.service';
import { createMockRepository } from '../utils/test-setup';

// Numbering talks to the database; these unit tests only need a number.
jest.mock('../../src/common/numbering/document-sequence', () => ({
  ...jest.requireActual('../../src/common/numbering/document-sequence'),
  nextDocumentNumber: jest.fn(async (_repo: unknown, _col: string, opts: any) =>
    'format' in opts ? opts.format(5) : `${opts.prefix}${'5'.padStart(opts.width, '0')}`,
  ),
}));

function makeQb(rows: any[]) {
  return {
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue(rows),
  } as any;
}

describe('StockAdjustmentService', () => {
  let service: StockAdjustmentService;
  let repo: ReturnType<typeof createMockRepository>;
  let lineRepo: ReturnType<typeof createMockRepository>;
  let dataSource: any;
  let balanceRepo: ReturnType<typeof createMockRepository>;
  let stock: { postForSource: jest.Mock };

  beforeEach(async () => {
    repo = createMockRepository<StockAdjustment>();
    lineRepo = createMockRepository<StockAdjustmentLine>();
    dataSource = { transaction: jest.fn() };
    balanceRepo = createMockRepository<StockBalance>();
    balanceRepo.find.mockResolvedValue([]);
    stock = { postForSource: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StockAdjustmentService,
        { provide: getRepositoryToken(StockAdjustment), useValue: repo },
        { provide: getRepositoryToken(StockAdjustmentLine), useValue: lineRepo },
        { provide: DataSource, useValue: dataSource },
        { provide: getRepositoryToken(StockBalance), useValue: balanceRepo },
        { provide: StockEntryService, useValue: stock },
      ],
    }).compile();
    service = module.get(StockAdjustmentService);
  });

  afterEach(() => jest.clearAllMocks());

  describe('create', () => {
    it('generates a number, computes variance and persists header + lines', async () => {
      const manager = {
        create: jest.fn((_e: any, data: any) => data),
        save: jest.fn(async (_e: any, data: any) => data),
      };
      dataSource.transaction.mockImplementation(async (cb: any) => cb(manager));
      // findOne is invoked at the end of create to reload the saved record.
      repo.findOne.mockResolvedValue({
        id: 'saved-1',
        lines: [],
      } as any);

      const result = await service.create({
        warehouseId: 'w1',
        adjustmentType: 'Physical Count',
        lines: [
          { physicalQuantity: 12, systemQuantity: 10 },
          { physicalQuantity: 8, systemQuantity: 10 },
        ],
      } as any);

      // Header created as DRAFT
      expect(manager.create).toHaveBeenCalledWith(
        StockAdjustment,
        expect.objectContaining({ status: AdjustmentStatus.DRAFT }),
      );
      // A line's adjustmentQuantity + variancePercentage derived from qty deltas.
      const linesCall = manager.create.mock.calls.find((c) => c[0] === StockAdjustmentLine);
      expect(linesCall![1]).toMatchObject({
        adjustmentQuantity: 2,
        variancePercentage: 20,
      });
      expect(result.id).toBe('saved-1');
    });
  });

  describe('findAll', () => {
    it('applies status filter and reloads each row via findOne', async () => {
      const qb = makeQb([{ id: 'a1' }]);
      (repo.createQueryBuilder as jest.Mock).mockReturnValue(qb);
      repo.findOne.mockResolvedValue({ id: 'a1', lines: [] } as any);

      const result = await service.findAll({ status: 'Draft' });

      expect(qb.andWhere).toHaveBeenCalledWith('stockAdjustment.status = :status', {
        status: 'Draft',
      });
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('a1');
    });
  });

  describe('findOne', () => {
    it('throws NotFoundException when missing', async () => {
      repo.findOne.mockResolvedValue(null);
      await expect(service.findOne('x')).rejects.toThrow(NotFoundException);
    });

    it('maps lines onto the response dto', async () => {
      repo.findOne.mockResolvedValue({
        id: 'a1',
        lines: [{ id: 'l1' }],
      } as any);
      const result = await service.findOne('a1');
      expect(result.lines).toHaveLength(1);
    });
  });

  describe('update', () => {
    it('rejects updates to non-draft adjustments', async () => {
      repo.findOne.mockResolvedValue({
        id: 'a1',
        status: AdjustmentStatus.SUBMITTED,
      } as any);
      await expect(service.update('a1', {} as any)).rejects.toThrow(BadRequestException);
    });

    it('saves and reloads a draft adjustment', async () => {
      repo.findOne
        .mockResolvedValueOnce({ id: 'a1', status: AdjustmentStatus.DRAFT } as any)
        .mockResolvedValueOnce({
          id: 'a1',
          status: AdjustmentStatus.DRAFT,
          lines: [],
        } as any);
      repo.save.mockResolvedValue({} as any);
      const result = await service.update('a1', { notes: 'x' } as any);
      expect(repo.save).toHaveBeenCalled();
      expect(result.id).toBe('a1');
    });
  });

  describe('remove', () => {
    it('blocks deletion of a posted adjustment', async () => {
      repo.findOne.mockResolvedValue({ id: 'a1', isPosted: true } as any);
      await expect(service.remove('a1')).rejects.toThrow(BadRequestException);
    });

    it('deletes lines then header in a transaction', async () => {
      repo.findOne.mockResolvedValue({ id: 'a1', isPosted: false } as any);
      const manager = { delete: jest.fn().mockResolvedValue({}) };
      dataSource.transaction.mockImplementation(async (cb: any) => cb(manager));
      await service.remove('a1');
      expect(manager.delete).toHaveBeenCalledWith(StockAdjustmentLine, {
        stockAdjustmentId: 'a1',
      });
      expect(manager.delete).toHaveBeenCalledWith(StockAdjustment, { id: 'a1' });
    });
  });

  describe('approve/post', () => {
    it('approve moves only a submitted adjustment and stamps approvedAt', async () => {
      repo.update.mockResolvedValue({ affected: 1 } as any);
      repo.findOne.mockResolvedValue({
        id: 'a1',
        status: AdjustmentStatus.APPROVED,
        lines: [],
      } as any);
      const result = await service.approve('a1');
      expect(repo.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'a1' }),
        expect.objectContaining({
          status: AdjustmentStatus.APPROVED,
          approvedAt: expect.any(Date),
        }),
      );
      expect(result.status).toBe(AdjustmentStatus.APPROVED);
    });

    it('approve refuses an adjustment that is not submitted', async () => {
      repo.update.mockResolvedValue({ affected: 0 } as any);
      repo.findOne.mockResolvedValue({ id: 'a1', status: AdjustmentStatus.DRAFT } as any);
      await expect(service.approve('a1')).rejects.toThrow(BadRequestException);
    });

    it('post rejects when not approved and moves no stock', async () => {
      repo.update.mockResolvedValue({ affected: 0 } as any);
      repo.findOne.mockResolvedValue({
        id: 'a1',
        status: AdjustmentStatus.DRAFT,
        lines: [],
      } as any);
      await expect(service.post('a1')).rejects.toThrow(BadRequestException);
      expect(stock.postForSource).not.toHaveBeenCalled();
    });

    it('post books write-ons in and write-offs out through one stock entry', async () => {
      repo.update.mockResolvedValue({ affected: 1 } as any);
      repo.findOne.mockResolvedValue({
        id: 'a1',
        adjustmentNumber: 'ADJ-1',
        warehouseId: 'W1',
        status: AdjustmentStatus.APPROVED,
        lines: [
          {
            itemId: 'i1',
            itemCode: 'I1',
            itemName: 'I1',
            adjustmentQuantity: 2,
            valuationRate: 5,
            uom: 'pcs',
          },
          {
            itemId: 'i2',
            itemCode: 'I2',
            itemName: 'I2',
            adjustmentQuantity: -3,
            valuationRate: 7,
            uom: 'pcs',
          },
          {
            itemId: 'i3',
            itemCode: 'I3',
            itemName: 'I3',
            adjustmentQuantity: 0,
            valuationRate: 1,
            uom: 'pcs',
          },
        ],
      } as any);
      stock.postForSource.mockResolvedValue({ id: 'se-1' });
      await service.post('a1');
      const doc = stock.postForSource.mock.calls[0][0];
      expect(doc).toMatchObject({ referenceType: 'Stock Adjustment', referenceId: 'a1' });
      expect(doc.lines).toEqual([
        expect.objectContaining({ itemId: 'i1', quantity: 2, rate: 5, toLocationId: 'W1' }),
        expect.objectContaining({ itemId: 'i2', quantity: 3, fromLocationId: 'W1' }),
      ]);
      expect(repo.update).toHaveBeenLastCalledWith(
        { id: 'a1' },
        expect.objectContaining({ status: AdjustmentStatus.POSTED, stockEntryId: 'se-1' }),
      );
    });

    it('post releases its claim when the stock entry fails', async () => {
      repo.update.mockResolvedValue({ affected: 1 } as any);
      repo.findOne.mockResolvedValue({
        id: 'a1',
        warehouseId: 'W1',
        status: AdjustmentStatus.APPROVED,
        lines: [
          { itemId: 'i1', itemCode: 'I1', itemName: 'I1', adjustmentQuantity: -1, uom: 'pcs' },
        ],
      } as any);
      stock.postForSource.mockRejectedValue(new BadRequestException('Insufficient stock'));
      await expect(service.post('a1')).rejects.toThrow('Insufficient stock');
      expect(repo.update).toHaveBeenLastCalledWith(
        { id: 'a1', status: AdjustmentStatus.APPROVED },
        { isPosted: false },
      );
    });
  });
});
