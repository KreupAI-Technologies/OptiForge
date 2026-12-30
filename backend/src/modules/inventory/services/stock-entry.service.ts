import { Injectable, NotFoundException, BadRequestException, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { PrismaService } from '../../prisma/prisma.service';
import { StockValuationService } from './stock-valuation.service';
import { StockBalanceService } from './stock-balance.service';
import { AuditLogger } from '../../../common/logging/audit-logger.service';
import { nextSequentialNumberPrisma, PrismaRawClient } from '../../../common/numbering';
import { CreateStockEntryDto, UpdateStockEntryDto, StockEntryResponseDto } from '../dto';
import {
  StockEntryType,
  StockEntryStatus,
  MovementDirection,
} from '../entities/stock-entry.entity';
import { LEDGER_OUTBOX_EVENT } from '../../finance/posting/ledger-outbox.entity';
import { stockPostingDocument } from '../../finance/posting/stock-posting-rules';
import {
  entryImpact,
  LedgerEntryInput,
  ledgerMoves,
  movementSummary,
  stockLedger,
} from './stock-ledger';
import { companyCurrency } from '../../../common/tenancy';

/** Sources that post their own ledger journal for the stock they bring in. */
export const LEDGER_POSTED_BY_SOURCE = ['Goods Receipt'];

@Injectable()
export class StockEntryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stockValuationService: StockValuationService,
    private readonly stockBalanceService: StockBalanceService,
    private readonly auditLogger: AuditLogger,
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  async create(createDto: CreateStockEntryDto): Promise<StockEntryResponseDto> {
    return await this.prisma.$transaction((tx) => this.createIn(tx, createDto));
  }

  /** Creates a draft entry inside the caller's Prisma transaction. */
  async createIn(
    tx: Prisma.TransactionClient,
    createDto: CreateStockEntryDto,
  ): Promise<StockEntryResponseDto> {
    const entryTypeName = this.toEnumName(StockEntryType, createDto.entryType);
    const entryNumber = await this.generateEntryNumber(tx, entryTypeName);
    const movementDirection = this.getMovementDirection(entryTypeName);

    // Calculate total value
    const totalValue =
      createDto.lines.reduce(
        (sum, line) => sum + Number(line.quantity) * (Number(line.rate) || 0),
        0,
      ) + (Number(createDto.additionalCosts) || 0);

    const stockEntry = await tx.stockEntry.create({
      data: {
        entryNumber,
        entryType: entryTypeName as any,
        movementDirection: movementDirection as any,
        postingDate: createDto.postingDate ? new Date(createDto.postingDate) : new Date(),
        postingTime: new Date(),
        totalValue,
        status: 'DRAFT' as any,
        isPosted: false,
        referenceType: createDto.referenceType,
        referenceId: createDto.referenceId,
        referenceNumber: createDto.referenceNumber,
        fromWarehouseId: createDto.fromWarehouseId,
        toWarehouseId: createDto.toWarehouseId,
        supplierId: createDto.supplierId,
        supplierName: createDto.supplierName,
        customerId: createDto.customerId,
        customerName: createDto.customerName,
        currency: createDto.currency || companyCurrency(),
        additionalCosts: Number(createDto.additionalCosts) || 0,
        remarks: createDto.remarks,
        createdBy: (createDto as any).createdBy || 'SYSTEM',
        lines: {
          create: createDto.lines.map((lineDto, index) => ({
            lineNumber: index + 1,
            itemId: lineDto.itemId,
            itemCode: lineDto.itemCode,
            itemName: lineDto.itemName,
            quantity: Number(lineDto.quantity),
            uom: lineDto.uom,
            rate: Number(lineDto.rate) || 0,
            amount: Number(lineDto.quantity) * (Number(lineDto.rate) || 0),
            stockQuantity: Number(lineDto.quantity),
            stockUom: lineDto.uom,
            description: lineDto.description,
            fromLocationName: lineDto.fromLocationName,
            toLocationName: lineDto.toLocationName,
            batchId: lineDto.batchId,
            batchNumber: lineDto.batchNumber,
            serialNumberId: lineDto.serialNumberId,
            serialNumber: lineDto.serialNumber,
            glAccountId: lineDto.glAccountId,
            remarks: lineDto.remarks,
            // Posting moves stock by line location ("warehouseId[:bin]"). A
            // line with neither takes the entry's warehouses for its
            // direction, otherwise the entry would post without moving stock.
            // Lines that set one side (repack issue/receive lines) are kept.
            ...(lineDto.fromLocationId || lineDto.toLocationId
              ? { fromLocationId: lineDto.fromLocationId, toLocationId: lineDto.toLocationId }
              : {
                  fromLocationId:
                    movementDirection !== 'IN' ? createDto.fromWarehouseId || undefined : undefined,
                  toLocationId:
                    movementDirection !== 'OUT' ? createDto.toWarehouseId || undefined : undefined,
                }),
          })),
        },
      },
      include: { lines: true },
    });

    return this.mapToResponseDto(stockEntry);
  }

  async findAll(filters?: any): Promise<StockEntryResponseDto[]> {
    const where: any = {};

    if (filters?.status) {
      where.status = this.toEnumName(StockEntryStatus, filters.status);
    }

    if (filters?.entryType) {
      where.entryType = this.toEnumName(StockEntryType, filters.entryType);
    }

    if (filters?.warehouseId) {
      where.OR = [{ fromWarehouseId: filters.warehouseId }, { toWarehouseId: filters.warehouseId }];
    }

    if (filters?.startDate) {
      where.postingDate = { gte: new Date(filters.startDate) };
    }

    if (filters?.endDate) {
      where.postingDate = { ...where.postingDate, lte: new Date(filters.endDate) };
    }

    const entries = await this.prisma.stockEntry.findMany({
      where,
      include: { lines: true },
      orderBy: { postingDate: 'desc' },
    });
    return entries.map((e) => this.mapToResponseDto(e));
  }

  async getPendingPost(): Promise<StockEntryResponseDto[]> {
    const entries = await this.prisma.stockEntry.findMany({
      where: { status: 'SUBMITTED' as any, isPosted: false },
      include: { lines: true },
      orderBy: { postingDate: 'asc' },
    });
    return entries.map((e) => this.mapToResponseDto(e));
  }

  private async postedForLedger(itemIds?: string[]): Promise<LedgerEntryInput[]> {
    const entries = await this.prisma.stockEntry.findMany({
      where: {
        isPosted: true,
        ...(itemIds ? { lines: { some: { itemId: { in: itemIds } } } } : {}),
      },
      include: { lines: true },
    });
    const warehouses = await this.prisma.warehouse.findMany({
      select: { id: true, warehouseName: true },
    });
    const nameOf = new Map(warehouses.map((w) => [w.id, w.warehouseName]));
    return entries.map((e) => ({
      ...e,
      entryType: this.toDisplay(StockEntryType, e.entryType),
      fromWarehouseName:
        e.fromWarehouseName || (e.fromWarehouseId ? nameOf.get(e.fromWarehouseId) : null) || null,
      toWarehouseName:
        e.toWarehouseName || (e.toWarehouseId ? nameOf.get(e.toWarehouseId) : null) || null,
    })) as unknown as LedgerEntryInput[];
  }

  /** Ledger moves of posted entries, optionally for one item or warehouse. */
  async ledgerMovesFor(filter: { itemId?: string; warehouseId?: string } = {}) {
    return ledgerMoves(
      await this.postedForLedger(filter.itemId ? [filter.itemId] : undefined),
      filter,
    );
  }

  /** Receipts, issues and transfers per warehouse in a date range (default: this month). */
  async getMovementSummary(
    filters: { startDate?: string; endDate?: string; warehouseId?: string } = {},
  ) {
    const now = new Date();
    const from = filters.startDate
      ? new Date(filters.startDate)
      : new Date(now.getFullYear(), now.getMonth(), 1);
    const to = filters.endDate
      ? new Date(new Date(filters.endDate).getTime() + 86_400_000)
      : new Date(now.getTime() + 86_400_000);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      throw new BadRequestException('Invalid date range');
    }
    const moves = ledgerMoves(await this.postedForLedger(), {
      warehouseId: filters.warehouseId || undefined,
    });
    return {
      from: from.toISOString(),
      to: to.toISOString(),
      ...movementSummary(moves, { from, to }),
    };
  }

  /** Ledger quantity before and after a posted entry, per item and warehouse. */
  async getImpact(id: string) {
    const entry = await this.prisma.stockEntry.findUnique({
      where: { id },
      include: { lines: true },
    });
    if (!entry) {
      throw new NotFoundException(`Stock entry with ID ${id} not found`);
    }
    if (!entry.isPosted) return [];
    const itemIds = [...new Set(entry.lines.map((l) => l.itemId))];
    const moves = ledgerMoves(await this.postedForLedger(itemIds)).filter((m) =>
      itemIds.includes(m.itemId),
    );
    return entryImpact(moves, id);
  }

  /** Stock ledger from posted entries; see stock-ledger.ts. */
  async getStockLedger(
    filters: { itemId?: string; warehouseId?: string; startDate?: string; endDate?: string } = {},
  ) {
    for (const d of [filters.startDate, filters.endDate]) {
      if (d && Number.isNaN(new Date(d).getTime())) {
        throw new BadRequestException(`Invalid date: ${d}`);
      }
    }
    const entries = await this.prisma.stockEntry.findMany({
      where: {
        isPosted: true,
        ...(filters.itemId ? { lines: { some: { itemId: filters.itemId } } } : {}),
        ...(filters.endDate ? { postingDate: { lte: new Date(filters.endDate) } } : {}),
      },
      include: { lines: true },
    });
    return stockLedger(
      entries.map((e) => ({
        ...e,
        entryType: this.toDisplay(StockEntryType, e.entryType),
      })) as unknown as LedgerEntryInput[],
      filters,
    );
  }

  async findOne(id: string): Promise<StockEntryResponseDto> {
    const entry = await this.prisma.stockEntry.findUnique({
      where: { id },
      include: { lines: true },
    });

    if (!entry) {
      throw new NotFoundException(`Stock entry with ID ${id} not found`);
    }

    return this.mapToResponseDto(entry);
  }

  /** Edits and deletes are allowed only while the entry is a draft. */
  private async requireDraft(id: string, action: string) {
    const entry = await this.prisma.stockEntry.findUnique({ where: { id } });
    if (!entry) {
      throw new NotFoundException(`Stock entry with ID ${id} not found`);
    }
    if (entry.status !== ('DRAFT' as any) || entry.isPosted) {
      throw new BadRequestException(`Only a draft stock entry can be ${action}`);
    }
    return entry;
  }

  async update(id: string, updateDto: UpdateStockEntryDto): Promise<StockEntryResponseDto> {
    await this.requireDraft(id, 'changed');
    const updated = await this.prisma.stockEntry.update({
      where: { id },
      data: updateDto as any,
      include: { lines: true },
    });
    return this.mapToResponseDto(updated);
  }

  async remove(id: string): Promise<void> {
    await this.requireDraft(id, 'deleted');
    await this.prisma.stockEntry.delete({
      where: { id },
    });
  }

  /**
   * Moves an entry from one status to the next only if it is still in one of
   * the expected statuses (a single conditional UPDATE, so two clicks or two
   * users can't both win).
   */
  private async transition(id: string, from: string[], to: string, action: string) {
    const { count } = await this.prisma.stockEntry.updateMany({
      where: { id, status: { in: from as any[] }, isPosted: false },
      data: { status: to as any },
    });
    if (count === 0) {
      const entry = await this.prisma.stockEntry.findUnique({ where: { id } });
      if (!entry) {
        throw new NotFoundException(`Stock entry with ID ${id} not found`);
      }
      throw new BadRequestException(
        `Stock entry ${entry.entryNumber} is ${this.toDisplay(StockEntryStatus, entry.status)} and cannot be ${action}`,
      );
    }
    return this.findOne(id);
  }

  async submit(id: string): Promise<StockEntryResponseDto> {
    return this.transition(id, ['DRAFT'], 'SUBMITTED', 'submitted');
  }

  /**
   * Posts a submitted entry to stock: receipts add to the destination
   * balance at the blended rate, issues take from the source balance at its
   * current rate and are refused when stock is short. Everything happens in
   * one transaction with the entry and each balance row locked, so a double
   * post or two concurrent issues can't drive stock below zero.
   *
   * The value moved goes to the general ledger (GAP-14): the journal is
   * queued in ledger_posting_outbox in this same transaction, and the
   * finance module posts it right after commit (and retries it if the
   * ledger refuses, e.g. a closed period).
   */
  async post(id: string): Promise<StockEntryResponseDto> {
    const { entry, ledgerQueued } = await this.prisma.$transaction((tx) => this.postIn(tx, id));
    if (ledgerQueued) this.events?.emit(LEDGER_OUTBOX_EVENT);
    return entry;
  }

  /**
   * Creates, submits and posts the stock entry for a source document (an
   * adjustment, a transfer dispatch or receipt) in one transaction. The
   * entry is keyed by referenceType + referenceId: when one is already
   * posted for that source it is returned as is, so a retried request
   * moves the stock once.
   */
  async postForSource(
    dto: CreateStockEntryDto & { referenceType: string; referenceId: string },
  ): Promise<StockEntryResponseDto> {
    const { entry, ledgerQueued } = await this.prisma.$transaction(
      async (tx) => {
        const existing = await tx.stockEntry.findFirst({
          where: { referenceType: dto.referenceType, referenceId: dto.referenceId },
          include: { lines: true },
        });
        if (existing?.isPosted) {
          return { entry: this.mapToResponseDto(existing), ledgerQueued: false };
        }
        const id = existing?.id ?? (await this.createIn(tx, dto)).id;
        await tx.stockEntry.update({ where: { id }, data: { status: 'SUBMITTED' as any } });
        return this.postIn(tx, id);
      },
      { timeout: 60_000 },
    );
    if (ledgerQueued) this.events?.emit(LEDGER_OUTBOX_EVENT);
    return entry;
  }

  /**
   * Posts a submitted entry inside the caller's Prisma transaction (see
   * post()). ledgerQueued tells the caller to wake the ledger queue after commit.
   */
  async postIn(
    tx: Prisma.TransactionClient,
    id: string,
  ): Promise<{ entry: StockEntryResponseDto; ledgerQueued: boolean }> {
    // An UPDATE takes the row lock (the id column is uuid in the migrated
    // schema, which a raw text parameter can't be compared with).
    const locked = await tx.stockEntry.updateMany({
      where: { id },
      data: { updatedAt: new Date() },
    });
    const entry = locked.count
      ? await tx.stockEntry.findUnique({ where: { id }, include: { lines: true } })
      : null;
    if (!entry) {
      throw new NotFoundException(`Stock entry with ID ${id} not found`);
    }
    if (entry.isPosted) {
      throw new BadRequestException('Stock entry already posted');
    }
    if (entry.status !== ('SUBMITTED' as any)) {
      throw new BadRequestException(
        `Stock entry ${entry.entryNumber} must be submitted before posting (it is ${this.toDisplay(StockEntryStatus, entry.status)})`,
      );
    }

    // Lock balances in a fixed order so two entries touching the same items
    // can't deadlock.
    const moves = entry.lines.flatMap((line) => [
      ...(line.fromLocationId
        ? [{ line, warehouseId: line.fromLocationId.split(':')[0], dir: 'OUT' as const }]
        : []),
      ...(line.toLocationId
        ? [{ line, warehouseId: line.toLocationId.split(':')[0], dir: 'IN' as const }]
        : []),
    ]);
    if (moves.length === 0) {
      throw new BadRequestException(
        `Stock entry ${entry.entryNumber} has no warehouse on any line, so posting would not move stock`,
      );
    }
    const keys = [...new Set(moves.map((m) => `${m.line.itemId}:${m.warehouseId}`))].sort();
    for (const key of keys) {
      // Serialises creating the first balance row for an item/warehouse too.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${'stock_balance:' + (TenantContext.companyId() ?? '') + ':' + key}))::text`;
    }

    let valueIn = 0;
    let valueOut = 0;

    // Issues first, so a transfer within one warehouse is checked against
    // the stock that is there before it moves.
    for (const { line, warehouseId } of moves.filter((m) => m.dir === 'OUT')) {
      const balances: any[] = await tx.$queryRaw`
        SELECT * FROM "stock_balances"
        WHERE "itemId" = ${line.itemId} AND "warehouseId" = ${warehouseId}
        AND "companyId" IS NOT DISTINCT FROM ${TenantContext.companyId() ?? null}
        ORDER BY "id"
        FOR UPDATE
      `;
      const balance = balances[0];
      if (!balance || Number(balance.availableQuantity) < Number(line.quantity)) {
        throw new BadRequestException(
          `Insufficient stock for item ${line.itemCode} in warehouse ${warehouseId}`,
        );
      }
      const method = balance.valuationMethod || 'Weighted Average';
      const rate =
        method === 'Weighted Average'
          ? Number(balance.valuationRate)
          : (
              await this.stockValuationService.calculateIssueValue(
                line.itemId,
                warehouseId,
                Number(line.quantity),
                method,
                tx,
              )
            ).averageRate;

      await tx.stockEntryLine.update({
        where: { id: line.id },
        data: { rate, amount: rate * Number(line.quantity) },
      });
      (line as any).rate = rate;
      valueOut += rate * Number(line.quantity);

      const newAvailable = Number(balance.availableQuantity) - Number(line.quantity);
      await tx.stockBalance.update({
        where: { id: balance.id },
        data: {
          availableQuantity: newAvailable,
          totalQuantity: Number(balance.totalQuantity) - Number(line.quantity),
          freeQuantity: Number(balance.freeQuantity) - Number(line.quantity),
          stockValue: newAvailable * Number(balance.valuationRate),
          lastIssueDate: new Date(),
          lastUpdatedTime: new Date(),
        },
      });
    }

    const ins = moves.filter((m) => m.dir === 'IN');
    // A repack (kit assembly / disassembly) turns the stock it issues into
    // the stock it receives: lines received without a rate carry the value
    // issued, shared by quantity, so the movement nets to nothing in the
    // ledger.
    const unpriced = ins.filter((m) => !(Number(m.line.rate) > 0));
    if (entry.entryType === ('REPACK' as any) && valueOut > 0 && unpriced.length === ins.length) {
      const totalQty = ins.reduce((s, m) => s + Number(m.line.quantity), 0);
      let left = Math.round(valueOut * 100) / 100;
      ins.forEach(({ line }, i) => {
        const share =
          i === ins.length - 1
            ? left
            : Math.round(((valueOut * Number(line.quantity)) / totalQty) * 100) / 100;
        left = Math.round((left - share) * 100) / 100;
        (line as any).rate = share / Number(line.quantity);
      });
      for (const { line } of ins) {
        await tx.stockEntryLine.update({
          where: { id: line.id },
          data: { rate: line.rate, amount: Number(line.rate) * Number(line.quantity) },
        });
      }
    }

    for (const { line, warehouseId } of ins) {
      const balances: any[] = await tx.$queryRaw`
        SELECT * FROM "stock_balances"
        WHERE "itemId" = ${line.itemId} AND "warehouseId" = ${warehouseId}
        AND "companyId" IS NOT DISTINCT FROM ${TenantContext.companyId() ?? null}
        ORDER BY "id"
        FOR UPDATE
      `;
      const balance =
        balances[0] ??
        (await tx.stockBalance.create({
          data: {
            itemId: line.itemId,
            itemCode: line.itemCode,
            itemName: line.itemName,
            warehouseId,
            warehouseName: '',
            availableQuantity: 0,
            totalQuantity: 0,
            freeQuantity: 0,
            valuationRate: 0,
            uom: line.uom,
            stockValue: 0,
            lastUpdatedTime: new Date(),
          } as any,
        }));

      valueIn += Number(line.rate) * Number(line.quantity);
      const method = balance.valuationMethod || 'Weighted Average';
      const { valuationRate, stockValue } = await this.stockValuationService.calculateNewRate(
        line.itemId,
        warehouseId,
        method,
        Number(line.quantity),
        Number(line.rate),
        balance,
        tx,
      );

      await tx.stockBalance.update({
        where: { id: balance.id },
        data: {
          availableQuantity: Number(balance.availableQuantity) + Number(line.quantity),
          totalQuantity: Number(balance.totalQuantity) + Number(line.quantity),
          freeQuantity: Number(balance.freeQuantity) + Number(line.quantity),
          valuationRate,
          stockValue,
          lastReceiptDate: new Date(),
          lastUpdatedTime: new Date(),
        },
      });
    }

    const posted = await tx.stockEntry.update({
      where: { id: entry.id },
      data: {
        status: 'POSTED' as any,
        isPosted: true,
        postedAt: new Date(),
        updatedBy: 'SYSTEM',
        // The value moved, at the rates posted (a draft's total only knows
        // the rates typed in; issues are valued here).
        totalValue:
          Math.round((Math.max(valueIn, valueOut) + (Number(entry.additionalCosts) || 0)) * 100) /
          100,
      },
      include: { lines: true },
    });

    const journal = stockPostingDocument({
      entryId: entry.id,
      entryNumber: entry.entryNumber,
      entryType: String(entry.entryType),
      postingDate: entry.postingDate,
      valueIn,
      valueOut,
      postedBy: entry.createdBy ?? undefined,
      projectId: entry.projectId,
    });
    // A goods receipt posts its own journal (procurement, Dr inventory /
    // Cr GRNI, with the invoice matched against it); its stock entry only
    // moves the quantities.
    const ledgerQueued = !!journal && !LEDGER_POSTED_BY_SOURCE.includes(entry.referenceType ?? '');
    if (journal && ledgerQueued) {
      await tx.ledgerPostingOutbox.create({
        data: {
          companyId: entry.companyId,
          sourceType: journal.sourceType,
          sourceId: journal.sourceId,
          reference: journal.reference,
          document: { ...journal, date: journal.date.toISOString().slice(0, 10) } as any,
        },
      });
    }

    this.auditLogger.logAction('STOCK_POST', entry.createdBy || 'SYSTEM', {
      entryId: entry.id,
      entryNumber: entry.entryNumber,
      type: entry.entryType,
      totalValue: posted.totalValue,
    });

    return { entry: this.mapToResponseDto(posted), ledgerQueued };
  }

  /**
   * Cancels an entry that has not been posted. A posted entry has moved
   * stock: reverse it with a return or adjustment entry instead.
   */
  async cancel(id: string): Promise<StockEntryResponseDto> {
    return this.transition(id, ['DRAFT', 'SUBMITTED'], 'CANCELLED', 'cancelled');
  }

  private async generateEntryNumber(tx: PrismaRawClient, entryType: string): Promise<string> {
    const prefix = `${this.getEntryPrefix(entryType)}-${new Date().getFullYear()}-`;
    return nextSequentialNumberPrisma(tx, 'stock_entries', 'entryNumber', { prefix, width: 6 });
  }

  private getEntryPrefix(entryType: string): string {
    const prefixMap: Record<string, string> = {
      MATERIAL_RECEIPT: 'MR',
      MATERIAL_ISSUE: 'MI',
      MATERIAL_TRANSFER: 'MT',
      PURCHASE_RECEIPT: 'PR',
      PURCHASE_RETURN: 'PRN',
      SALES_ISSUE: 'SI',
      SALES_RETURN: 'SRN',
      PRODUCTION_RECEIPT: 'PD',
      PRODUCTION_ISSUE: 'PI',
      OPENING_STOCK: 'OS',
      REPACK: 'RPK',
      SCRAP: 'SCP',
      STOCK_RECONCILIATION: 'SR',
    };
    return prefixMap[entryType] || 'SE';
  }

  private getMovementDirection(entryType: string): string {
    const inTypes = [
      'MATERIAL_RECEIPT',
      'PURCHASE_RECEIPT',
      'SALES_RETURN',
      'PRODUCTION_RECEIPT',
      'OPENING_STOCK',
    ];

    const outTypes = [
      'MATERIAL_ISSUE',
      'PURCHASE_RETURN',
      'SALES_ISSUE',
      'PRODUCTION_ISSUE',
      'SCRAP',
    ];

    if (inTypes.includes(entryType)) return 'IN';
    if (outTypes.includes(entryType)) return 'OUT';
    return 'INTERNAL';
  }

  private mapToResponseDto(entry: any): StockEntryResponseDto {
    return {
      ...entry,
      // Prisma returns enum member names (e.g. MATERIAL_RECEIPT); the API
      // contract is the entity enum's display strings (e.g. "Material Receipt").
      entryType: this.toDisplay(StockEntryType, entry.entryType),
      movementDirection: this.toDisplay(MovementDirection, entry.movementDirection),
      status: this.toDisplay(StockEntryStatus, entry.status),
      lines: entry.lines?.map((line: any) => ({ ...line })) || [],
    } as any;
  }

  private toEnumName(enumObj: Record<string, string>, display: string): string {
    const hit = Object.entries(enumObj).find(([, value]) => value === display);
    return hit ? hit[0] : display;
  }

  private toDisplay(enumObj: Record<string, string>, name: string): string {
    return enumObj[name] ?? name;
  }
}
