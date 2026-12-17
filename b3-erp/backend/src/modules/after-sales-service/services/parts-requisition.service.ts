import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { RaiseRequisitionDto } from '../dto/parts-requisition.dto';
import { PartsMovement } from '../entities/parts-movement.entity';
import { SparePart } from '../entities/spare-part.entity';
import { PartsMovementService } from './parts-movement.service';

const round = (v: number) => Math.round(v * 100) / 100;
const today = () => new Date().toISOString().slice(0, 10);

/**
 * Spare-parts requisition workflow on top of as_parts_movement:
 * raise (from the catalog) → approve / reject → issue. Issuing takes the
 * quantities out of the after-sales spare-parts stock (after_sales_spare_parts)
 * under a row lock, refuses when stock is short, and records the matching
 * consumption (SPC-…) against the job.
 */
@Injectable()
export class PartsRequisitionService {
  constructor(
    @InjectRepository(PartsMovement)
    private readonly movements: Repository<PartsMovement>,
    private readonly parts: PartsMovementService,
  ) {}

  async raise(dto: RaiseRequisitionDto, actor?: string): Promise<Record<string, any>> {
    const ids = [...new Set(dto.items.map((i) => i.partId))];
    if (ids.length !== dto.items.length) {
      throw new BadRequestException('Each part may appear only once in a requisition');
    }
    const saved = await this.movements.manager.transaction(async (m) => {
      const catalog = await m.getRepository(SparePart).find({ where: { id: In(ids), isActive: true } });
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
          currentStock: Number(part.stockLevel) || 0,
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
          deliveryLocation: dto.deliveryLocation ?? 'Service store',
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
      row.meta = { ...(row.meta ?? {}), approvedBy: actor ?? null, approvalDate: today(), approvalNote: note ?? null };
    });
  }

  async reject(id: string, actor?: string, note?: string): Promise<Record<string, any>> {
    if (!note?.trim()) {
      throw new BadRequestException('Give a reason for rejecting the requisition');
    }
    return this.transition(id, ['submitted', 'draft', 'approved'], async (row) => {
      row.status = 'rejected';
      row.items = (row.items ?? []).map((i: any) => ({ ...i, approvedQuantity: 0, status: 'rejected' }));
      row.meta = { ...(row.meta ?? {}), rejectedBy: actor ?? null, rejectionDate: today(), rejectionReason: note };
    });
  }

  /** Issues the approved quantities from stock and records the consumption. */
  async issue(id: string, actor?: string, note?: string): Promise<Record<string, any>> {
    return this.transition(id, ['approved'], async (row, m) => {
      const lines = (row.items ?? []) as any[];
      const partIds = lines.map((l) => l.partId).filter(Boolean);
      if (partIds.length !== lines.length) {
        throw new BadRequestException(
          'This requisition has lines that are not linked to catalog parts and cannot be issued from stock',
        );
      }
      const stock = await m.getRepository(SparePart).find({
        where: { id: In(partIds) },
        lock: { mode: 'pessimistic_write' },
      });
      const byId = new Map(stock.map((p) => [p.id, p]));
      const short: string[] = [];
      for (const l of lines) {
        const part = byId.get(l.partId);
        const qty = Number(l.approvedQuantity) || 0;
        if (!part || (Number(part.stockLevel) || 0) < qty) {
          short.push(`${l.partNumber} (need ${qty}, have ${part ? Number(part.stockLevel) || 0 : 0})`);
        }
      }
      if (short.length) {
        throw new BadRequestException(`Not enough stock: ${short.join(', ')}`);
      }

      const consumed: any[] = [];
      for (const l of lines) {
        const part = byId.get(l.partId)!;
        const qty = Number(l.approvedQuantity) || 0;
        const before = Number(part.stockLevel) || 0;
        part.stockLevel = before - qty;
        await m.getRepository(SparePart).update({ id: part.id }, { stockLevel: part.stockLevel });
        l.receivedQuantity = qty;
        l.status = 'received';
        consumed.push({
          id: l.id,
          partId: part.id,
          partNumber: l.partNumber,
          partName: l.partName,
          category: l.category,
          manufacturer: l.manufacturer ?? '',
          quantityConsumed: qty,
          unitCost: Number(l.unitCost) || 0,
          totalCost: round((Number(l.unitCost) || 0) * qty),
          stockBefore: before,
          stockAfter: part.stockLevel,
          reason: 'defective',
          replacementType: 'identical',
          warranty: false,
          notes: '',
        });
      }
      const meta = row.meta ?? {};
      const consumption = await this.parts.createWithin(
        m,
        'consumption',
        {
          consumptionDate: today(),
          consumedBy: meta.requestedBy ?? actor ?? null,
          technicianId: '',
          department: meta.department ?? 'Service Operations',
          serviceRequestId: meta.serviceRequestId,
          customerName: row.customerName,
          jobType: 'repair',
          location: meta.deliveryLocation ?? row.warehouse ?? '',
          workOrderNumber: meta.serviceRequestId ?? row.jobNumber,
          consumptionType: meta.priority === 'urgent' ? 'emergency' : 'planned',
          approvalStatus: 'approved',
          approvedBy: meta.approvedBy ?? null,
          approvalDate: meta.approvalDate ?? today(),
          laborHours: 0,
          completionStatus: 'completed',
          costCenter: meta.department ?? 'Service Operations',
          billable: false,
          notes: `Issued against requisition ${row.reference}`,
          attachments: [],
          requisitionId: row.id,
          requisitionReference: row.reference,
          items: consumed,
        },
        actor,
      );

      row.items = lines;
      row.status = 'delivered';
      row.meta = {
        ...meta,
        actualCost: round(consumed.reduce((a, c) => a + c.totalCost, 0)),
        deliveredDate: today(),
        receivedBy: actor ?? null,
        issueNote: note ?? null,
        consumptionId: consumption.reference,
        consumptionRecordId: consumption.id,
      };
    });
  }

  private async transition(
    id: string,
    from: string[],
    apply: (row: PartsMovement, m: EntityManager) => Promise<void>,
  ): Promise<Record<string, any>> {
    const saved = await this.movements.manager.transaction(async (m) => {
      const row = await m.getRepository(PartsMovement).findOne({
        where: { id, movementType: 'requisition' },
        lock: { mode: 'pessimistic_write' },
      });
      if (!row) {
        throw new NotFoundException('Requisition not found');
      }
      if (!from.includes(row.status)) {
        throw new BadRequestException(`A ${row.status} requisition cannot be changed this way`);
      }
      await apply(row, m);
      return m.getRepository(PartsMovement).save(row);
    });
    return this.parts.get('requisition', saved.id);
  }
}
