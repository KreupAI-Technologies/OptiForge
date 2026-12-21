import { randomUUID } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { StockEntryType } from '../../inventory/entities/stock-entry.entity';
import { StockEntryService } from '../../inventory/services/stock-entry.service';
import { RaiseRequisitionDto } from '../dto/parts-requisition.dto';
import { PartsMovement } from '../entities/parts-movement.entity';
import { SparePart } from '../entities/spare-part.entity';
import { PartsMovementService } from './parts-movement.service';
import { SparePartStockService } from './spare-part-stock.service';

/** referenceType of the stock entry a requisition issue posts (one per requisition). */
export const REQUISITION_STOCK_REFERENCE = 'Service Parts Requisition';
/** A claim older than this is taken to be from a request that died. */
const ISSUE_CLAIM_MS = 120_000;

const round = (v: number) => Math.round(v * 100) / 100;
const today = () => new Date().toISOString().slice(0, 10);

/**
 * Spare-parts requisition workflow on top of as_parts_movement:
 * raise (from the catalog) → approve / reject → issue. Issuing posts a
 * Material Issue stock entry in the inventory module for the items the parts
 * are linked to, refuses when stock is short, and records the matching
 * consumption (SPC-…) against the job.
 */
@Injectable()
export class PartsRequisitionService {
  constructor(
    @InjectRepository(PartsMovement)
    private readonly movements: Repository<PartsMovement>,
    private readonly parts: PartsMovementService,
    private readonly stockEntries: StockEntryService,
    private readonly stock: SparePartStockService,
  ) {}

  async raise(dto: RaiseRequisitionDto, actor?: string): Promise<Record<string, any>> {
    const ids = [...new Set(dto.items.map((i) => i.partId))];
    if (ids.length !== dto.items.length) {
      throw new BadRequestException('Each part may appear only once in a requisition');
    }
    // The store the parts will be issued from, when one is named up front.
    const warehouse = dto.warehouseId ? await this.stock.resolveWarehouse(dto.warehouseId) : null;
    const catalog = await this.movements.manager
      .getRepository(SparePart)
      .find({ where: { id: In(ids), isActive: true } });
    const onHand = await this.stock.onHand(
      catalog.map((p) => p.itemId ?? ''),
      warehouse?.id,
    );
    const saved = await this.movements.manager.transaction(async (m) => {
      const byId = new Map(catalog.map((p) => [p.id, p]));
      const items = dto.items.map((line, idx) => {
        const part = byId.get(line.partId);
        if (!part) {
          throw new NotFoundException(`Spare part ${line.partId} not found`);
        }
        const unit = Number(part.price) || 0;
        return {
          id: `L${idx + 1}`,
          partId: part.id,
          partNumber: part.partNumber,
          partName: part.name,
          category: part.category ?? '',
          manufacturer: '',
          requestedQuantity: line.quantity,
          approvedQuantity: 0,
          receivedQuantity: 0,
          unitCost: unit,
          totalCost: round(unit * line.quantity),
          itemCode: part.itemCode ?? null,
          currentStock: part.itemId ? (onHand.get(part.itemId) ?? 0) : 0,
          urgencyLevel: dto.priority === 'urgent' ? 'critical' : 'normal',
          alternativeAccepted: false,
          supplierPartNumber: '',
          status: 'pending',
          notes: '',
        };
      });
      const total = round(items.reduce((a, i) => a + i.totalCost, 0));
      const row = await this.parts.createWithin(
        m,
        'requisition',
        {
          status: 'submitted',
          requestDate: today(),
          requiredDate: dto.requiredDate ?? today(),
          requestedBy: actor ?? null,
          department: dto.department ?? 'Service Operations',
          serviceRequestId: dto.serviceRequestId,
          customerName: dto.customerName,
          priority: dto.priority ?? 'medium',
          deliveryLocation: dto.deliveryLocation ?? warehouse?.warehouseName ?? 'Service store',
          ...(warehouse
            ? {
                warehouse: warehouse.warehouseCode,
                warehouseId: warehouse.id,
                warehouseCode: warehouse.warehouseCode,
                warehouseName: warehouse.warehouseName,
              }
            : {}),
          justification: dto.justification ?? '',
          internalNotes: '',
          estimatedCost: total,
          actualCost: 0,
          attachments: [],
          items,
        },
        actor,
      );
      return row;
    });
    return this.parts.get('requisition', saved.id);
  }

  async approve(id: string, actor?: string, note?: string): Promise<Record<string, any>> {
    return this.transition(id, ['submitted', 'draft'], async (row) => {
      row.status = 'approved';
      row.items = (row.items ?? []).map((i: any) => ({
        ...i,
        approvedQuantity: Number(i.requestedQuantity) || 0,
        status: 'approved',
      }));
      row.meta = {
        ...(row.meta ?? {}),
        approvedBy: actor ?? null,
        approvalDate: today(),
        approvalNote: note ?? null,
      };
    });
  }

  async reject(id: string, actor?: string, note?: string): Promise<Record<string, any>> {
    if (!note?.trim()) {
      throw new BadRequestException('Give a reason for rejecting the requisition');
    }
    return this.transition(id, ['submitted', 'draft', 'approved'], async (row) => {
      row.status = 'rejected';
      row.items = (row.items ?? []).map((i: any) => ({
        ...i,
        approvedQuantity: 0,
        status: 'rejected',
      }));
      row.meta = {
        ...(row.meta ?? {}),
        rejectedBy: actor ?? null,
        rejectionDate: today(),
        rejectionReason: note,
      };
    });
  }

  /**
   * Issues the approved quantities from inventory and records the
   * consumption against the job.
   *
   * Every line's part must be linked to an inventory item; the parts leave
   * the requisition's warehouse (or the one named here, or the company's
   * default store) through one posted Material Issue stock entry, so the
   * stock ledger and the ledger posting rules (Dr stock consumption / Cr
   * inventory) apply. The requisition is claimed first (status issuing) and
   * the stock entry is keyed to it, so issuing twice moves stock once; a
   * failed post (e.g. not enough stock) puts the requisition back to
   * approved and moves nothing.
   */
  async issue(
    id: string,
    actor?: string,
    note?: string,
    warehouseRef?: string,
  ): Promise<Record<string, any>> {
    const token = randomUUID();
    const claim = await this.movements.manager.transaction(async (m) => {
      const row = await this.lockRequisition(m, id);
      if (row.status === 'delivered') return { done: true as const, row };
      if (row.status === 'issuing') {
        const started = Date.parse(row.meta?.issueStartedAt ?? '');
        if (Number.isFinite(started) && Date.now() - started < ISSUE_CLAIM_MS) {
          throw new ConflictException('This requisition is being issued; try again shortly');
        }
      } else if (row.status !== 'approved') {
        throw new BadRequestException(`A ${row.status} requisition cannot be changed this way`);
      }
      const lines = (row.items ?? []) as any[];
      const issued = lines.filter((l) => (Number(l.approvedQuantity) || 0) > 0);
      if (!issued.length) throw new BadRequestException('Nothing is approved to issue');
      if (issued.some((l) => !l.partId)) {
        throw new BadRequestException(
          'This requisition has lines that are not linked to catalog parts and cannot be issued from stock',
        );
      }
      const parts = await this.stock.partsById(issued.map((l) => l.partId));
      const unlinked = issued
        .filter((l) => !parts.get(l.partId)?.itemId)
        .map((l) => l.partNumber || l.partId);
      if (unlinked.length) {
        throw new BadRequestException(
          `Link these spare parts to an inventory item before issuing: ${unlinked.join(', ')}`,
        );
      }
      const warehouse = await this.stock.resolveWarehouse(warehouseRef ?? row.meta?.warehouseId);
      const uoms = await this.stock.uoms(issued.map((l) => parts.get(l.partId)!.itemId!));
      row.status = 'issuing';
      row.warehouse = warehouse.warehouseCode;
      row.meta = {
        ...(row.meta ?? {}),
        warehouseId: warehouse.id,
        warehouseCode: warehouse.warehouseCode,
        warehouseName: warehouse.warehouseName,
        issueToken: token,
        issueStartedAt: new Date().toISOString(),
      };
      await m.getRepository(PartsMovement).save(row);
      return {
        done: false as const,
        row,
        warehouse,
        lines: issued.map((l) => {
          const part = parts.get(l.partId)!;
          return {
            line: l,
            itemId: part.itemId!,
            itemCode: part.itemCode ?? part.itemId!,
            itemName: part.itemName ?? part.name,
            uom: uoms.get(part.itemId!) ?? 'PCS',
            quantity: Number(l.approvedQuantity),
          };
        }),
      };
    });
    if (claim.done) return this.parts.get('requisition', claim.row.id);
    const { row, warehouse, lines } = claim;

    let entry: Awaited<ReturnType<StockEntryService['postForSource']>>;
    try {
      entry = await this.stockEntries.postForSource({
        entryType: StockEntryType.MATERIAL_ISSUE,
        postingDate: today(),
        referenceType: REQUISITION_STOCK_REFERENCE,
        referenceId: row.id,
        referenceNumber: row.reference,
        fromWarehouseId: warehouse.id,
        remarks: `Service parts issued against requisition ${row.reference}${row.meta?.serviceRequestId ? ` (job ${row.meta.serviceRequestId})` : ''}`,
        createdBy: actor ?? 'SYSTEM',
        lines: lines.map((l) => ({
          itemId: l.itemId,
          itemCode: l.itemCode,
          itemName: l.itemName,
          quantity: l.quantity,
          uom: l.uom,
          rate: 0,
          fromLocationId: warehouse.id,
        })),
      } as any);
    } catch (err: any) {
      await this.release(row.id, token);
      if (err instanceof BadRequestException && /Insufficient stock/.test(err.message)) {
        throw new BadRequestException(
          `Not enough stock in warehouse ${warehouse.warehouseCode}: ${err.message.replace(/ in warehouse \S+$/, '')}`,
        );
      }
      throw err;
    }

    const rateByItem = new Map<string, number>(
      (entry.lines ?? []).map((l: any) => [String(l.itemId), Number(l.rate) || 0]),
    );
    const after = await this.stock.onHand(
      lines.map((l) => l.itemId),
      warehouse.id,
    );

    const saved = await this.movements.manager.transaction(async (m) => {
      const current = await this.lockRequisition(m, id);
      if (current.status !== 'issuing' || current.meta?.issueToken !== token) return current;
      const meta = current.meta ?? {};
      const items = (current.items ?? []) as any[];
      const consumed: any[] = [];
      for (const { line, itemId, itemCode, quantity } of lines) {
        const item = items.find((i) => i.id === line.id) ?? line;
        const unitCost = rateByItem.get(itemId) || Number(item.unitCost) || 0;
        const stockAfter = after.get(itemId) ?? 0;
        item.receivedQuantity = quantity;
        item.status = 'received';
        consumed.push({
          id: item.id,
          partId: item.partId,
          partNumber: item.partNumber,
          partName: item.partName,
          itemCode,
          category: item.category,
          manufacturer: item.manufacturer ?? '',
          quantityConsumed: quantity,
          unitCost: round(unitCost),
          totalCost: round(unitCost * quantity),
          stockBefore: stockAfter + quantity,
          stockAfter,
          reason: 'defective',
          replacementType: 'identical',
          warranty: false,
          notes: '',
        });
      }
      const consumption = await this.parts.createWithin(
        m,
        'consumption',
        {
          consumptionDate: today(),
          consumedBy: meta.requestedBy ?? actor ?? null,
          technicianId: '',
          department: meta.department ?? 'Service Operations',
          serviceRequestId: meta.serviceRequestId,
          customerName: current.customerName,
          jobType: 'repair',
          location: warehouse.warehouseName ?? warehouse.warehouseCode,
          warehouse: warehouse.warehouseCode,
          workOrderNumber: meta.serviceRequestId ?? current.jobNumber,
          consumptionType: meta.priority === 'urgent' ? 'emergency' : 'planned',
          approvalStatus: 'approved',
          approvedBy: meta.approvedBy ?? null,
          approvalDate: meta.approvalDate ?? today(),
          laborHours: 0,
          completionStatus: 'completed',
          costCenter: meta.department ?? 'Service Operations',
          billable: false,
          notes: `Issued against requisition ${current.reference}`,
          attachments: [],
          requisitionId: current.id,
          requisitionReference: current.reference,
          stockEntryId: entry.id,
          stockEntryNumber: entry.entryNumber,
          items: consumed,
        },
        actor,
      );

      current.items = items;
      current.status = 'delivered';
      const { issueToken: _t, issueStartedAt: _s, ...rest } = meta;
      current.meta = {
        ...rest,
        actualCost: round(consumed.reduce((a, c) => a + c.totalCost, 0)),
        deliveredDate: today(),
        receivedBy: actor ?? null,
        issueNote: note ?? null,
        consumptionId: consumption.reference,
        consumptionRecordId: consumption.id,
        stockEntryId: entry.id,
        stockEntryNumber: entry.entryNumber,
      };
      return m.getRepository(PartsMovement).save(current);
    });
    return this.parts.get('requisition', saved.id);
  }

  /** Puts a claimed requisition back to approved after a failed stock post. */
  private async release(id: string, token: string): Promise<void> {
    await this.movements.manager.transaction(async (m) => {
      const row = await this.lockRequisition(m, id);
      if (row.status !== 'issuing' || row.meta?.issueToken !== token) return;
      const { issueToken: _t, issueStartedAt: _s, ...rest } = row.meta ?? {};
      row.status = 'approved';
      row.meta = rest;
      await m.getRepository(PartsMovement).save(row);
    });
  }

  private async lockRequisition(m: EntityManager, id: string): Promise<PartsMovement> {
    const row = await m.getRepository(PartsMovement).findOne({
      where: { id, movementType: 'requisition' },
      lock: { mode: 'pessimistic_write' },
    });
    if (!row) throw new NotFoundException('Requisition not found');
    return row;
  }

  private async transition(
    id: string,
    from: string[],
    apply: (row: PartsMovement, m: EntityManager) => Promise<void>,
  ): Promise<Record<string, any>> {
    const saved = await this.movements.manager.transaction(async (m) => {
      const row = await this.lockRequisition(m, id);
      if (!from.includes(row.status)) {
        throw new BadRequestException(`A ${row.status} requisition cannot be changed this way`);
      }
      await apply(row, m);
      return m.getRepository(PartsMovement).save(row);
    });
    return this.parts.get('requisition', saved.id);
  }
}
