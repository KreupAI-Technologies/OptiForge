import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, IsNull } from 'typeorm';
import {
  StockTransfer,
  StockTransferLine,
  TransferStatus,
} from '../entities/stock-transfer.entity';
import { CreateStockTransferDto, UpdateStockTransferDto, StockTransferResponseDto } from '../dto';
import { nextDocumentNumber } from '../../../common/numbering';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { StockEntryType } from '../entities/stock-entry.entity';
import {
  DispatchStockTransferDto,
  ReceiveStockTransferDto,
} from '../dto/create-stock-transfer.dto';
import { StockEntryService } from './stock-entry.service';
import { Warehouse } from '../entities/warehouse.entity';
import { assertStatusFor } from '../../../common/approvals/edit-status';

/**
 * Stock between dispatch and receipt sits in this pseudo-warehouse (one
 * balance per item and company), so it is counted and valued while on the road.
 */
export const TRANSIT_WAREHOUSE_ID = 'IN-TRANSIT';

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const today = () => new Date().toISOString().slice(0, 10);

/** The filled-in carrier fields; an empty one leaves what the transfer already says. */
const pickDefined = ({
  transporterName,
  vehicleNumber,
  driverName,
  lrNumber,
}: DispatchStockTransferDto) =>
  Object.fromEntries(
    Object.entries({ transporterName, vehicleNumber, driverName, lrNumber }).filter(([, v]) => v),
  );

@Injectable()
export class StockTransferService {
  constructor(
    @InjectRepository(StockTransfer)
    private readonly stockTransferRepository: Repository<StockTransfer>,
    @InjectRepository(StockTransferLine)
    private readonly stockTransferLineRepository: Repository<StockTransferLine>,
    private readonly dataSource: DataSource,
    private readonly stockEntryService: StockEntryService,
  ) {}

  async create(createDto: CreateStockTransferDto): Promise<StockTransferResponseDto> {
    return this.dataSource
      .transaction(async (manager) => {
        const transferNumber = await this.generateTransferNumber();

        // Lines are saved below; passing them here too would save them twice
        // (the relation cascades).
        const { lines: _lines, ...header } = createDto;
        if (createDto.fromWarehouseId === createDto.toWarehouseId) {
          throw new BadRequestException('Source and destination warehouses must differ');
        }
        // Warehouse names are stored on the transfer (not-null columns); the
        // client sends only ids.
        const names = new Map(
          (
            await manager.find(Warehouse, {
              where: [{ id: createDto.fromWarehouseId }, { id: createDto.toWarehouseId }],
              select: ['id', 'warehouseName', 'warehouseCode'],
            })
          ).map((w) => [w.id, w.warehouseName || w.warehouseCode]),
        );
        for (const id of [createDto.fromWarehouseId, createDto.toWarehouseId]) {
          if (!names.has(id)) throw new BadRequestException(`Unknown warehouse ${id}`);
        }
        const transfer = manager.create(StockTransfer, {
          ...header,
          fromWarehouseName: names.get(createDto.fromWarehouseId),
          toWarehouseName: names.get(createDto.toWarehouseId),
          transferNumber,
          status: TransferStatus.DRAFT,
          totalValue: 0,
        });

        const saved = await manager.save(StockTransfer, transfer);

        const lines = createDto.lines.map((lineDto) =>
          manager.create(StockTransferLine, {
            ...lineDto,
            stockTransferId: saved.id,
            dispatchedQuantity: 0,
            receivedQuantity: 0,
          }),
        );

        await manager.save(StockTransferLine, lines);
        return saved.id;
      })
      .then((id) => this.findOne(id));
  }

  async findAll(filters?: any): Promise<StockTransferResponseDto[]> {
    const query = this.stockTransferRepository.createQueryBuilder('stockTransfer');

    if (filters?.status) {
      query.andWhere('stockTransfer.status = :status', {
        status: filters.status,
      });
    }

    if (filters?.warehouseId) {
      query.andWhere(
        '(stockTransfer.fromWarehouseId = :warehouseId OR stockTransfer.toWarehouseId = :warehouseId)',
        { warehouseId: filters.warehouseId },
      );
    }

    query.orderBy('stockTransfer.transferDate', 'DESC');
    const transfers = await query.getMany();
    return Promise.all(transfers.map((t) => this.findOne(t.id)));
  }

  async getInTransit(): Promise<StockTransferResponseDto[]> {
    const transfers = await this.stockTransferRepository.find({
      where: { status: TransferStatus.IN_TRANSIT },
      order: { transferDate: 'ASC' },
    });
    return Promise.all(transfers.map((t) => this.findOne(t.id)));
  }

  async findOne(id: string): Promise<StockTransferResponseDto> {
    const transfer = await this.stockTransferRepository.findOne({
      where: { id },
      relations: ['lines'],
    });

    if (!transfer) {
      throw new NotFoundException(`Stock transfer with ID ${id} not found`);
    }

    return this.mapToResponseDto(transfer);
  }

  async update(id: string, updateDto: UpdateStockTransferDto): Promise<StockTransferResponseDto> {
    const transfer = await this.stockTransferRepository.findOne({
      where: { id },
    });

    if (!transfer) {
      throw new NotFoundException(`Stock transfer with ID ${id} not found`);
    }

    if (transfer.status !== TransferStatus.DRAFT) {
      throw new BadRequestException('Can only update draft transfers');
    }

    Object.assign(transfer, updateDto);
    await this.stockTransferRepository.save(transfer);
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    const transfer = await this.stockTransferRepository.findOne({
      where: { id },
    });

    if (!transfer) {
      throw new NotFoundException(`Stock transfer with ID ${id} not found`);
    }

    if (transfer.status !== TransferStatus.DRAFT) {
      throw new BadRequestException('Can only delete draft transfers');
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.delete(StockTransferLine, { stockTransferId: id });
      await manager.delete(StockTransfer, { id });
    });
  }

  async submit(id: string): Promise<StockTransferResponseDto> {
    const transfer = await this.stockTransferRepository.findOne({
      where: { id },
    });

    if (!transfer) {
      throw new NotFoundException(`Stock transfer with ID ${id} not found`);
    }

    // Resubmitting a dispatched transfer would let it be dispatched again.
    assertStatusFor(
      transfer.status,
      [TransferStatus.DRAFT, TransferStatus.REJECTED],
      'submit',
      'stock transfer',
    );
    transfer.status = TransferStatus.SUBMITTED;
    await this.stockTransferRepository.save(transfer);
    return this.findOne(id);
  }

  async approve(id: string): Promise<StockTransferResponseDto> {
    const transfer = await this.stockTransferRepository.findOne({
      where: { id },
    });

    if (!transfer) {
      throw new NotFoundException(`Stock transfer with ID ${id} not found`);
    }

    if (transfer.status !== TransferStatus.SUBMITTED && transfer.status !== TransferStatus.DRAFT) {
      throw new BadRequestException('Only submitted transfers can be approved');
    }

    transfer.status = TransferStatus.APPROVED;
    transfer.approvedAt = new Date();
    await this.stockTransferRepository.save(transfer);
    return this.findOne(id);
  }

  async reject(id: string, rejectionReason?: string): Promise<StockTransferResponseDto> {
    const transfer = await this.stockTransferRepository.findOne({
      where: { id },
    });

    if (!transfer) {
      throw new NotFoundException(`Stock transfer with ID ${id} not found`);
    }

    if (
      transfer.status === TransferStatus.RECEIVED ||
      transfer.status === TransferStatus.IN_TRANSIT ||
      transfer.status === TransferStatus.CANCELLED
    ) {
      throw new BadRequestException(`Cannot reject a transfer in status ${transfer.status}`);
    }

    transfer.status = TransferStatus.REJECTED;
    transfer.rejectedAt = new Date();
    if (rejectionReason) {
      transfer.rejectionReason = rejectionReason;
    }
    await this.stockTransferRepository.save(transfer);
    return this.findOne(id);
  }

  /**
   * Dispatches an approved transfer: the requested quantities leave the
   * source warehouse for the in-transit pool (TRANSIT_WAREHOUSE_ID) through
   * a posted StockEntryService transfer, at the source's valuation rate. The
   * transfer is claimed (status In Transit) first, so two dispatches can't
   * both move stock; a failed post puts it back to Approved.
   */
  async dispatch(
    id: string,
    carriage: DispatchStockTransferDto = {},
  ): Promise<StockTransferResponseDto> {
    const claimed = await this.stockTransferRepository.update(
      { id, status: TransferStatus.APPROVED },
      { status: TransferStatus.IN_TRANSIT },
    );
    const transfer = await this.stockTransferRepository.findOne({
      where: { id },
      relations: ['lines'],
    });
    if (!transfer) {
      throw new NotFoundException(`Stock transfer with ID ${id} not found`);
    }
    if (!claimed.affected) {
      throw new BadRequestException(
        `Transfer ${transfer.transferNumber} is ${transfer.status}; only an approved transfer can be dispatched`,
      );
    }
    try {
      const entry = await this.stockEntryService.postForSource({
        entryType: StockEntryType.MATERIAL_TRANSFER,
        postingDate: today(),
        referenceType: 'Stock Transfer Dispatch',
        referenceId: transfer.id,
        referenceNumber: transfer.transferNumber,
        fromWarehouseId: transfer.fromWarehouseId,
        toWarehouseId: TRANSIT_WAREHOUSE_ID,
        lines: transfer.lines.map((l) => ({
          itemId: l.itemId,
          itemCode: l.itemCode,
          itemName: l.itemName,
          quantity: Number(l.requestedQuantity),
          uom: l.uom,
          rate: 0,
          fromLocationId: transfer.fromWarehouseId,
          toLocationId: TRANSIT_WAREHOUSE_ID,
        })),
      } as any);
      const rateOf = new Map(entry.lines.map((l: any) => [l.itemId, Number(l.rate) || 0]));
      await this.dataSource.transaction(async (manager) => {
        let total = 0;
        for (const line of transfer.lines) {
          const rate = rateOf.get(line.itemId) ?? 0;
          const qty = Number(line.requestedQuantity);
          total += rate * qty;
          await manager.update(
            StockTransferLine,
            { id: line.id },
            {
              dispatchedQuantity: qty,
              rate,
              amount: round2(rate * qty),
            },
          );
        }
        await manager.update(
          StockTransfer,
          { id },
          {
            ...pickDefined(carriage),
            dispatchedAt: new Date(),
            dispatchedBy: TenantContext.current()?.userId,
            dispatchedByName: TenantContext.current()?.username,
            dispatchStockEntryId: entry.id,
            totalValue: round2(total),
          },
        );
      });
    } catch (err) {
      await this.stockTransferRepository.update(
        { id, status: TransferStatus.IN_TRANSIT, dispatchStockEntryId: IsNull() },
        { status: TransferStatus.APPROVED },
      );
      throw err;
    }
    return this.findOne(id);
  }

  /**
   * Receives an in-transit transfer at the destination. Each line's received
   * quantity (default: all dispatched) moves from the in-transit pool to the
   * destination warehouse; damaged and missing quantity is written off from
   * transit (a Scrap entry) and recorded on the line as damage / shortage.
   */
  async receive(
    id: string,
    receiveData?: ReceiveStockTransferDto,
  ): Promise<StockTransferResponseDto> {
    const claimed = await this.stockTransferRepository.update(
      { id, status: TransferStatus.IN_TRANSIT },
      { status: TransferStatus.RECEIVED },
    );
    const transfer = await this.stockTransferRepository.findOne({
      where: { id },
      relations: ['lines'],
    });
    if (!transfer) {
      throw new NotFoundException(`Stock transfer with ID ${id} not found`);
    }
    if (!claimed.affected) {
      throw new BadRequestException(
        `Transfer ${transfer.transferNumber} is ${transfer.status}; only an in-transit transfer can be received`,
      );
    }
    try {
      const given = new Map((receiveData?.lines || []).map((l) => [l.lineId, l]));
      const plan = transfer.lines.map((line) => {
        const dispatched = Number(line.dispatchedQuantity);
        const g = given.get(line.id);
        const received = g?.receivedQuantity ?? dispatched;
        const damaged = g?.damageQuantity ?? 0;
        if (received < 0 || damaged < 0 || received + damaged > dispatched) {
          throw new BadRequestException(
            `Item ${line.itemCode}: received ${received} + damaged ${damaged} exceeds the ${dispatched} dispatched`,
          );
        }
        return { line, received, damaged, shortage: dispatched - received - damaged };
      });
      const mk = (quantity: number, line: StockTransferLine, to?: string) => ({
        itemId: line.itemId,
        itemCode: line.itemCode,
        itemName: line.itemName,
        quantity,
        uom: line.uom,
        rate: 0,
        fromLocationId: TRANSIT_WAREHOUSE_ID,
        ...(to ? { toLocationId: to } : {}),
      });
      const receiptLines = plan
        .filter((p) => p.received > 0)
        .map((p) => mk(p.received, p.line, transfer.toWarehouseId));
      const lossLines = plan
        .filter((p) => p.damaged + p.shortage > 0)
        .map((p) => mk(p.damaged + p.shortage, p.line));
      const receipt = receiptLines.length
        ? await this.stockEntryService.postForSource({
            entryType: StockEntryType.MATERIAL_TRANSFER,
            postingDate: today(),
            referenceType: 'Stock Transfer Receipt',
            referenceId: transfer.id,
            referenceNumber: transfer.transferNumber,
            fromWarehouseId: TRANSIT_WAREHOUSE_ID,
            toWarehouseId: transfer.toWarehouseId,
            lines: receiptLines,
          } as any)
        : null;
      if (lossLines.length) {
        await this.stockEntryService.postForSource({
          entryType: StockEntryType.SCRAP,
          postingDate: today(),
          referenceType: 'Stock Transfer Loss',
          referenceId: transfer.id,
          referenceNumber: transfer.transferNumber,
          fromWarehouseId: TRANSIT_WAREHOUSE_ID,
          remarks: `Damaged or short on receipt of ${transfer.transferNumber}`,
          lines: lossLines,
        } as any);
      }
      await this.dataSource.transaction(async (manager) => {
        for (const p of plan) {
          await manager.update(
            StockTransferLine,
            { id: p.line.id },
            {
              receivedQuantity: p.received,
              acceptedQuantity: p.received,
              damageQuantity: p.damaged,
              shortageQuantity: p.shortage,
            },
          );
        }
        await manager.update(StockTransfer, { id }, {
          receivedAt: new Date(),
          actualReceiptDate: new Date(),
          receivedBy: TenantContext.current()?.userId,
          receivedByName: TenantContext.current()?.username,
          receiptStockEntryId: receipt?.id as any,
          ...(receiveData?.remarks ? { remarks: receiveData.remarks } : {}),
        } as any);
      });
    } catch (err) {
      await this.stockTransferRepository.update(
        { id, status: TransferStatus.RECEIVED, receivedAt: IsNull() },
        { status: TransferStatus.IN_TRANSIT },
      );
      throw err;
    }
    return this.findOne(id);
  }

  async cancel(id: string): Promise<StockTransferResponseDto> {
    const transfer = await this.stockTransferRepository.findOne({
      where: { id },
    });

    if (!transfer) {
      throw new NotFoundException(`Stock transfer with ID ${id} not found`);
    }

    if (
      transfer.status === TransferStatus.RECEIVED ||
      transfer.status === TransferStatus.IN_TRANSIT
    ) {
      throw new BadRequestException(
        `Cannot cancel a ${transfer.status.toLowerCase()} transfer: its stock has already left the source warehouse`,
      );
    }

    transfer.status = TransferStatus.CANCELLED;
    transfer.cancelledAt = new Date();
    await this.stockTransferRepository.save(transfer);
    return this.findOne(id);
  }

  private async generateTransferNumber(): Promise<string> {
    const year = new Date().getFullYear();
    return nextDocumentNumber(this.stockTransferRepository, 'transferNumber', {
      format: (next) => {
        return `ST-${year}-${String(next).padStart(6, '0')}`;
      },
    });
  }

  private mapToResponseDto(transfer: StockTransfer): StockTransferResponseDto {
    return {
      ...transfer,
      lines: transfer.lines?.map((line) => ({ ...line })) || [],
    } as any;
  }
}
