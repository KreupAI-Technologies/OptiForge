import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import {
  StockAdjustment,
  StockAdjustmentLine,
  AdjustmentStatus,
} from '../entities/stock-adjustment.entity';
import {
  CreateStockAdjustmentDto,
  UpdateStockAdjustmentDto,
  StockAdjustmentResponseDto,
} from '../dto';
import { nextDocumentNumber } from '../../../common/numbering';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { assertNotOwnRecord } from '../../../common/approvals/segregation-of-duties';
import { StockBalance } from '../entities/stock-balance.entity';
import { StockEntryType } from '../entities/stock-entry.entity';
import { RejectStockAdjustmentDto } from '../dto/create-stock-adjustment.dto';
import { StockEntryService } from './stock-entry.service';

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

/** Write-on, write-off and net value of a set of adjustment lines. */
export function adjustmentTotals(lines: Array<{ adjustmentValue: number }>) {
  const positiveAdjustmentValue = round2(
    lines.reduce((s, l) => s + Math.max(0, Number(l.adjustmentValue)), 0),
  );
  const negativeAdjustmentValue = round2(
    lines.reduce((s, l) => s + Math.max(0, -Number(l.adjustmentValue)), 0),
  );
  return {
    positiveAdjustmentValue,
    negativeAdjustmentValue,
    totalAdjustmentValue: round2(positiveAdjustmentValue - negativeAdjustmentValue),
  };
}

@Injectable()
export class StockAdjustmentService {
  constructor(
    @InjectRepository(StockAdjustment)
    private readonly stockAdjustmentRepository: Repository<StockAdjustment>,
    @InjectRepository(StockAdjustmentLine)
    private readonly stockAdjustmentLineRepository: Repository<StockAdjustmentLine>,
    private readonly dataSource: DataSource,
    @InjectRepository(StockBalance)
    private readonly stockBalanceRepository: Repository<StockBalance>,
    private readonly stockEntryService: StockEntryService,
  ) {}

  async create(createDto: CreateStockAdjustmentDto): Promise<StockAdjustmentResponseDto> {
    const rates = await this.currentRates(
      createDto.warehouseId,
      createDto.lines.map((l) => l.itemId),
    );
    return await this.dataSource
      .transaction(async (manager) => {
        const adjustmentNumber = await this.generateAdjustmentNumber();
        const lines = createDto.lines.map((lineDto, index) => {
          const adjustmentQuantity =
            Number(lineDto.physicalQuantity) - Number(lineDto.systemQuantity);
          const valuationRate = Number(lineDto.valuationRate ?? rates.get(lineDto.itemId) ?? 0);
          return {
            ...lineDto,
            lineNumber: lineDto.lineNumber ?? index + 1,
            adjustmentQuantity,
            valuationRate,
            adjustmentValue: round2(adjustmentQuantity * valuationRate),
            systemValue: round2(Number(lineDto.systemQuantity) * valuationRate),
            physicalValue: round2(Number(lineDto.physicalQuantity) * valuationRate),
            variancePercentage:
              Number(lineDto.systemQuantity) > 0
                ? round2((adjustmentQuantity / Number(lineDto.systemQuantity)) * 100)
                : 0,
          };
        });
        const totals = adjustmentTotals(lines);

        const saved = await manager.save(
          StockAdjustment,
          manager.create(StockAdjustment, {
            ...createDto,
            lines: undefined,
            warehouseName: createDto.warehouseName || createDto.warehouseId,
            adjustmentNumber,
            status: AdjustmentStatus.DRAFT,
            createdBy: TenantContext.current()?.userId,
            ...totals,
          } as any),
        );

        await manager.save(
          StockAdjustmentLine,
          lines.map((l) =>
            manager.create(StockAdjustmentLine, { ...l, stockAdjustmentId: saved.id } as any),
          ),
        );
        return saved.id;
      })
      .then((id) => this.findOne(id));
  }

  /** Current valuation rate per item in a warehouse (0 when never stocked). */
  private async currentRates(warehouseId: string, itemIds: string[]): Promise<Map<string, number>> {
    if (!itemIds.length) return new Map();
    const balances = await this.stockBalanceRepository.find({
      where: { warehouseId, itemId: In(itemIds) },
    });
    return new Map(balances.map((b) => [b.itemId, Number(b.valuationRate) || 0]));
  }

  async findAll(filters?: any): Promise<StockAdjustmentResponseDto[]> {
    const query = this.stockAdjustmentRepository.createQueryBuilder('stockAdjustment');

    if (filters?.status) {
      query.andWhere('stockAdjustment.status = :status', {
        status: filters.status,
      });
    }

    if (filters?.adjustmentType) {
      query.andWhere('stockAdjustment.adjustmentType = :adjustmentType', {
        adjustmentType: filters.adjustmentType,
      });
    }

    if (filters?.warehouseId) {
      query.andWhere('stockAdjustment.warehouseId = :warehouseId', {
        warehouseId: filters.warehouseId,
      });
    }

    query.orderBy('stockAdjustment.adjustmentDate', 'DESC');
    const adjustments = await query.getMany();
    return Promise.all(adjustments.map((a) => this.findOne(a.id)));
  }

  async getPendingApproval(): Promise<StockAdjustmentResponseDto[]> {
    const adjustments = await this.stockAdjustmentRepository.find({
      where: { status: AdjustmentStatus.SUBMITTED },
      order: { adjustmentDate: 'ASC' },
    });
    return Promise.all(adjustments.map((a) => this.findOne(a.id)));
  }

  async findOne(id: string): Promise<StockAdjustmentResponseDto> {
    const adjustment = await this.stockAdjustmentRepository.findOne({
      where: { id },
      relations: ['lines'],
    });

    if (!adjustment) {
      throw new NotFoundException(`Stock adjustment with ID ${id} not found`);
    }

    return this.mapToResponseDto(adjustment);
  }

  async update(
    id: string,
    updateDto: UpdateStockAdjustmentDto,
  ): Promise<StockAdjustmentResponseDto> {
    const adjustment = await this.stockAdjustmentRepository.findOne({
      where: { id },
    });

    if (!adjustment) {
      throw new NotFoundException(`Stock adjustment with ID ${id} not found`);
    }

    if (adjustment.status !== AdjustmentStatus.DRAFT) {
      throw new BadRequestException('Can only update draft adjustments');
    }

    Object.assign(adjustment, updateDto);
    await this.stockAdjustmentRepository.save(adjustment);
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    const adjustment = await this.stockAdjustmentRepository.findOne({
      where: { id },
    });

    if (!adjustment) {
      throw new NotFoundException(`Stock adjustment with ID ${id} not found`);
    }

    if (adjustment.isPosted) {
      throw new BadRequestException('Cannot delete posted adjustment');
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.delete(StockAdjustmentLine, { stockAdjustmentId: id });
      await manager.delete(StockAdjustment, { id });
    });
  }

  /**
   * Moves an adjustment from one status to the next only while it is still in
   * an expected status (one conditional UPDATE, so two clicks can't both win).
   */
  private async transition(
    id: string,
    from: AdjustmentStatus[],
    patch: Partial<StockAdjustment>,
    action: string,
  ): Promise<StockAdjustmentResponseDto> {
    const result = await this.stockAdjustmentRepository.update(
      { id, status: In(from), isPosted: false },
      patch as any,
    );
    if (!result.affected) {
      const adjustment = await this.stockAdjustmentRepository.findOne({ where: { id } });
      if (!adjustment) {
        throw new NotFoundException(`Stock adjustment with ID ${id} not found`);
      }
      throw new BadRequestException(
        `Adjustment ${adjustment.adjustmentNumber} is ${adjustment.status} and cannot be ${action}`,
      );
    }
    return this.findOne(id);
  }

  async submit(id: string): Promise<StockAdjustmentResponseDto> {
    return this.transition(
      id,
      [AdjustmentStatus.DRAFT, AdjustmentStatus.REJECTED],
      { status: AdjustmentStatus.SUBMITTED },
      'submitted',
    );
  }

  async approve(id: string): Promise<StockAdjustmentResponseDto> {
    const user = TenantContext.current();
    // The conditional update below skips the TypeORM separation-of-duties
    // subscriber, so check here: whoever raised the adjustment can't approve it.
    const current = await this.stockAdjustmentRepository.findOne({ where: { id } });
    if (current) assertNotOwnRecord(current as unknown as Record<string, unknown>);
    return this.transition(
      id,
      [AdjustmentStatus.SUBMITTED],
      {
        status: AdjustmentStatus.APPROVED,
        approvedAt: new Date(),
        approvedBy: user?.userId,
        approvedByName: user?.username,
      },
      'approved',
    );
  }

  async reject(
    id: string,
    rejectData?: RejectStockAdjustmentDto,
  ): Promise<StockAdjustmentResponseDto> {
    return this.transition(
      id,
      [AdjustmentStatus.SUBMITTED, AdjustmentStatus.APPROVED],
      {
        status: AdjustmentStatus.REJECTED,
        rejectedAt: new Date(),
        rejectedBy: TenantContext.current()?.userId,
        rejectionReason: rejectData?.reason,
      },
      'rejected',
    );
  }

  /**
   * Posts an approved adjustment to stock through StockEntryService: one
   * Stock Reconciliation entry, write-ons into the warehouse at the line's
   * valuation rate and write-offs out of it at the current rate (refused when
   * the stock is not there). The ledger journal is queued by the stock
   * entry (ledger_posting_outbox). The adjustment is claimed first (isPosted)
   * so two posts can't both move stock; a failed post releases the claim.
   */
  async post(id: string): Promise<StockAdjustmentResponseDto> {
    const claimed = await this.stockAdjustmentRepository.update(
      { id, status: AdjustmentStatus.APPROVED, isPosted: false },
      { isPosted: true },
    );
    const adjustment = await this.stockAdjustmentRepository.findOne({
      where: { id },
      relations: ['lines'],
    });
    if (!adjustment) {
      throw new NotFoundException(`Stock adjustment with ID ${id} not found`);
    }
    if (!claimed.affected) {
      throw new BadRequestException(
        adjustment.isPosted
          ? `Adjustment ${adjustment.adjustmentNumber} is already posted`
          : 'Adjustment must be approved before posting',
      );
    }

    try {
      const moving = (adjustment.lines || []).filter((l) => Number(l.adjustmentQuantity) !== 0);
      let stockEntryId: string | null = null;
      if (moving.length) {
        const entry = await this.stockEntryService.postForSource({
          entryType: StockEntryType.STOCK_RECONCILIATION,
          postingDate: new Date().toISOString().slice(0, 10),
          referenceType: 'Stock Adjustment',
          referenceId: adjustment.id,
          referenceNumber: adjustment.adjustmentNumber,
          remarks: adjustment.reason || adjustment.remarks,
          lines: moving.map((l) => {
            const qty = Number(l.adjustmentQuantity);
            return {
              itemId: l.itemId,
              itemCode: l.itemCode,
              itemName: l.itemName,
              quantity: Math.abs(qty),
              uom: l.uom,
              rate: Number(l.valuationRate) || 0,
              ...(qty > 0
                ? { toLocationId: adjustment.warehouseId }
                : { fromLocationId: adjustment.warehouseId }),
            };
          }),
        } as any);
        stockEntryId = entry.id;
      }
      await this.stockAdjustmentRepository.update(
        { id },
        {
          status: AdjustmentStatus.POSTED,
          postedAt: new Date(),
          postedBy: TenantContext.current()?.userId,
          stockEntryId: stockEntryId as any,
        },
      );
    } catch (err) {
      await this.stockAdjustmentRepository.update(
        { id, status: AdjustmentStatus.APPROVED },
        { isPosted: false },
      );
      throw err;
    }
    return this.findOne(id);
  }

  private async generateAdjustmentNumber(): Promise<string> {
    const year = new Date().getFullYear();
    return nextDocumentNumber(this.stockAdjustmentRepository, 'adjustmentNumber', {
      format: (next) => {
        return `ADJ-${year}-${String(next).padStart(6, '0')}`;
      },
    });
  }

  private mapToResponseDto(adjustment: StockAdjustment): StockAdjustmentResponseDto {
    return {
      ...adjustment,
      lines: adjustment.lines?.map((line) => ({ ...line })) || [],
    } as any;
  }
}
