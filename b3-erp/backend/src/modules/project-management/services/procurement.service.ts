import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { InventoryReservation, ReservationStatus } from '../entities/inventory-reservation.entity';
import { PurchaseRequisition } from '../entities/purchase-requisition.entity';
import { GRN, GRNStatus } from '../entities/grn.entity';
import { BOMHeader, BOMStatus } from '../entities/bom-header.entity';
import { BOMDetail } from '../entities/bom-detail.entity';
import { Item } from '../../core/entities/item.entity';
import { StockBalance } from '../../inventory/entities/stock-balance.entity';
import { planReservations } from './reservation-plan';
import { bomStage, stockCheck, StockLineStatus } from './stock-check';
import { buildRequisitionItems, RequestedLine } from './project-pr-lines';
import { Project } from '../../project/entities/project.entity';
import { PurchaseRequisition as ProcurementRequisition, PRType } from '../../procurement/entities/purchase-requisition.entity';
import { PurchaseRequisitionService } from '../../procurement/services/purchase-requisition.service';

@Injectable()
export class ProcurementService {
    constructor(
        @InjectRepository(InventoryReservation)
        private reservationRepository: Repository<InventoryReservation>,
        @InjectRepository(PurchaseRequisition)
        private prRepository: Repository<PurchaseRequisition>,
        @InjectRepository(GRN)
        private grnRepository: Repository<GRN>,
        @InjectRepository(BOMHeader)
        private bomHeaderRepository: Repository<BOMHeader>,
        @InjectRepository(BOMDetail)
        private bomDetailRepository: Repository<BOMDetail>,
        @InjectRepository(Item)
        private itemRepository: Repository<Item>,
        private readonly moduleRef: ModuleRef,
    ) { }

    // --- Stock Reservation ---

    /**
     * Reserves each BOM line for the project when free stock covers it: free =
     * available stock across warehouses minus what pending project reservations
     * already hold. Lines already reserved for this project are skipped; lines
     * without enough stock are left for a purchase requisition.
     */
    async reserveBOMItems(projectId: string, bomHeaderId: string): Promise<number> {
        const header = await this.bomHeaderRepository.findOne({ where: { id: bomHeaderId } });
        if (!header || header.projectId !== projectId) throw new NotFoundException('BOM not found for this project');
        if (header.status !== BOMStatus.RELEASED) throw new BadRequestException('Only a released BOM can reserve stock');
        const bomDetails = await this.bomDetailRepository.find({ where: { headerId: bomHeaderId } });
        if (bomDetails.length === 0) return 0;

        return this.reservationRepository.manager.transaction(async (em) => {
            const itemIds = [...new Set(bomDetails.map((d) => d.itemId).filter(Boolean))];
            const stock = itemIds.length
                ? await em
                      .getRepository(StockBalance)
                      .createQueryBuilder('sb')
                      .select('sb.itemId', 'itemId')
                      .addSelect('COALESCE(SUM(sb.availableQuantity), 0)', 'qty')
                      .where('sb.itemId IN (:...itemIds)', { itemIds })
                      .groupBy('sb.itemId')
                      .getRawMany()
                : [];
            const held = await em.getRepository(InventoryReservation).find({
                where: { status: ReservationStatus.PENDING },
                lock: { mode: 'pessimistic_write' },
            });
            const plan = planReservations(
                projectId,
                bomDetails.map((d) => ({ id: d.id, itemId: d.itemId, quantity: Number(d.quantity) || 0 })),
                new Map(stock.map((r: any) => [String(r.itemId), Number(r.qty) || 0])),
                held.map((h) => ({ projectId: h.projectId, bomDetailId: h.bomDetailId, itemId: h.itemId, quantity: Number(h.quantityReserved) || 0 })),
            );
            for (const line of plan) {
                await em.getRepository(InventoryReservation).save(
                    em.getRepository(InventoryReservation).create({
                        projectId,
                        bomDetailId: line.bomDetailId,
                        itemId: line.itemId,
                        quantityReserved: line.quantity,
                        status: ReservationStatus.PENDING,
                    }),
                );
            }
            return plan.length;
        });
    }

    // --- Purchase Requisition (PR) ---

    /**
     * Raises a procurement purchase requisition (the one procurement approves
     * and converts to POs) for the lines the planner picked from the project's
     * released BOM, and submits it for approval. The requester is the signed-in
     * user. The older pm_purchase_requisitions rows had no lines and no approval
     * path, so nothing writes them any more.
     */
    async generatePRFromBOM(
        projectId: string,
        bomHeaderId: string,
        lines: RequestedLine[],
        requiredByDate?: string,
    ) {
        const bomHeader = await this.bomHeaderRepository.findOne({ where: { id: bomHeaderId } });
        if (!bomHeader || bomHeader.projectId !== projectId) {
            throw new NotFoundException('BOM not found for this project');
        }
        if (bomHeader.status !== BOMStatus.RELEASED) {
            throw new BadRequestException('BOM must be RELEASED before generating PR');
        }
        const project = await this.prRepository.manager.getRepository(Project).findOne({ where: { id: projectId } });
        if (!project) throw new NotFoundException(`Project ${projectId} not found`);

        const details = await this.bomDetailRepository.find({ where: { headerId: bomHeaderId }, relations: ['item'] });
        const today = new Date().toISOString().slice(0, 10);
        const required = requiredByDate && /^\d{4}-\d{2}-\d{2}$/.test(requiredByDate) ? requiredByDate : today;
        if (required < today) throw new BadRequestException('Required-by date is in the past');
        let items;
        try {
            items = buildRequisitionItems(details as any, lines, required);
        } catch (err) {
            throw new BadRequestException((err as Error).message);
        }

        const prs = this.moduleRef.get(PurchaseRequisitionService, { strict: false });
        const created = await prs.create({
            prDate: today,
            requiredByDate: required,
            prType: PRType.STANDARD,
            project: project.projectCode,
            purpose: `BOM shortfall for ${project.name} (BOM v${bomHeader.version ?? 1})`,
            items,
        } as any);
        return prs.submit(created.id);
    }

    /** The project's procurement requisitions, newest first. */
    async getPRs(projectId: string) {
        const project = await this.prRepository.manager.getRepository(Project).findOne({ where: { id: projectId } });
        if (!project?.projectCode) return [];
        return this.prRepository.manager.getRepository(ProcurementRequisition).find({
            where: { project: project.projectCode },
            order: { createdAt: 'DESC' },
            take: 200,
        });
    }

    /**
     * Latest-BOM line items for a project, shaped for the GRN entry screen.
     * Sourced from the project's most recent BOM (header + details + item),
     * so "ordered" quantities and descriptions reflect real BOM data rather
     * than hard-coded placeholders. receivedQty defaults to orderedQty.
     */
    async getGRNItems(projectId: string): Promise<Array<{
        id: string;
        itemId: string;
        description: string;
        orderedQty: number;
        receivedQty: number;
        unit: string;
    }>> {
        const header = await this.bomHeaderRepository.findOne({
            where: { projectId },
            order: { version: 'DESC', createdAt: 'DESC' },
        });
        if (!header) return [];

        const details = await this.bomDetailRepository.find({
            where: { headerId: header.id },
            relations: ['item'],
            order: { createdAt: 'ASC' },
        });

        return details.map((d) => {
            const orderedQty = Number(d.quantity) || 0;
            return {
                id: d.id,
                itemId: d.itemId,
                description: d.item?.itemName ?? d.item?.itemDescription ?? 'Item',
                orderedQty,
                receivedQty: orderedQty,
                unit: d.uom ?? d.item?.baseUOM ?? 'nos',
            };
        });
    }

    /**
     * Shortfall line items for a project's Purchase Requisition, sourced from
     * the latest BOM compared against on-hand item stock. Only BOM lines whose
     * required quantity exceeds current stock are returned, with the computed
     * shortfall and a suggested order quantity.
     */
    async hasBomHeader(projectId: string): Promise<boolean> {
        return (await this.bomHeaderRepository.count({ where: { projectId } })) > 0;
    }

    async getPRShortfallItems(projectId: string): Promise<Array<{
        id: string;
        itemId: string;
        name: string;
        category: string;
        shortfallQty: number;
        orderQty: number;
        unit: string;
        preferredVendor: string;
    }>> {
        const { lines } = await this.stockCheck(projectId);
        return lines
            .filter((l) => l.status === 'Shortfall')
            .map((l) => ({
                id: l.bomDetailId,
                itemId: l.itemId,
                name: l.name,
                category: l.category,
                shortfallQty: l.shortfallQty,
                orderQty: l.shortfallQty,
                unit: l.unit,
                preferredVendor: l.preferredVendor,
            }));
    }

    /** The BOM a project procures from: the given one, else the latest released, else the latest. */
    private async procurementBom(projectId: string, bomHeaderId?: string): Promise<BOMHeader | null> {
        if (bomHeaderId) {
            const header = await this.bomHeaderRepository.findOne({ where: { id: bomHeaderId } });
            if (!header || header.projectId !== projectId) throw new NotFoundException('BOM not found for this project');
            return header;
        }
        return (
            (await this.bomHeaderRepository.findOne({ where: { projectId, status: BOMStatus.RELEASED }, order: { version: 'DESC', createdAt: 'DESC' } })) ??
            (await this.bomHeaderRepository.findOne({ where: { projectId }, order: { version: 'DESC', createdAt: 'DESC' } }))
        );
    }

    /** Available stock per item and every pending reservation (what reserveBOMItems uses). */
    private async stockPosition(itemIds: string[]) {
        const stock = itemIds.length
            ? await this.reservationRepository.manager
                  .getRepository(StockBalance)
                  .createQueryBuilder('sb')
                  .select('sb.itemId', 'itemId')
                  .addSelect('COALESCE(SUM(sb.availableQuantity), 0)', 'qty')
                  .where('sb.itemId IN (:...itemIds)', { itemIds })
                  .groupBy('sb.itemId')
                  .getRawMany()
            : [];
        const held = await this.reservationRepository.find({ where: { status: ReservationStatus.PENDING } });
        return {
            available: new Map<string, number>(stock.map((r: any) => [String(r.itemId), Number(r.qty) || 0])),
            held: held.map((h) => ({ projectId: h.projectId, bomDetailId: h.bomDetailId, itemId: h.itemId, quantity: Number(h.quantityReserved) || 0 })),
        };
    }

    /** BOM lines of the project's procurement BOM against stock and reservations. */
    async stockCheck(projectId: string, bomHeaderId?: string): Promise<{
        bom: { id: string; name: string; version: number; status: string } | null;
        lines: Array<{
            bomDetailId: string; itemId: string; itemCode: string; name: string; category: string; unit: string;
            requiredQty: number; reservedQty: number; freeQty: number; shortfallQty: number; status: StockLineStatus;
            preferredVendor: string;
        }>;
    }> {
        const header = await this.procurementBom(projectId, bomHeaderId);
        if (!header) return { bom: null, lines: [] };
        const details = await this.bomDetailRepository.find({ where: { headerId: header.id }, relations: ['item'], order: { createdAt: 'ASC' } });
        const { available, held } = await this.stockPosition([...new Set(details.map((d) => d.itemId).filter(Boolean))]);
        const results = stockCheck(projectId, details.map((d) => ({ id: d.id, itemId: d.itemId, quantity: Number(d.quantity) || 0 })), available, held);
        const byId = new Map(details.map((d) => [d.id, d]));
        return {
            bom: { id: header.id, name: header.name, version: header.version, status: header.status },
            lines: results.map((r) => {
                const d = byId.get(r.bomDetailId)!;
                return {
                    ...r,
                    itemCode: d.item?.itemCode ?? '',
                    name: d.item?.itemName ?? d.item?.itemDescription ?? d.itemId,
                    category: d.item?.category ?? d.item?.itemType ?? '',
                    unit: d.uom ?? d.item?.baseUOM ?? '',
                    preferredVendor: d.item?.preferredVendorName ?? '',
                };
            }),
        };
    }

    /** The project's BOMs (archived left out) with where each stands against stock. */
    async projectBoms(projectId: string) {
        const headers = await this.bomHeaderRepository.find({ where: { projectId }, order: { version: 'DESC', createdAt: 'DESC' } });
        const live = headers.filter((h) => h.status !== BOMStatus.ARCHIVED);
        const out = [];
        for (const h of live) {
            const { lines } = await this.stockCheck(projectId, h.id);
            out.push({
                id: h.id,
                name: h.name,
                version: h.version,
                status: h.status,
                isLatest: h.isLatest,
                verifiedBy: h.verifiedBy ?? null,
                verifiedAt: h.verifiedAt ?? null,
                createdAt: h.createdAt,
                itemsCount: lines.length,
                reservedLines: lines.filter((l) => l.status === 'Reserved').length,
                availableLines: lines.filter((l) => l.status === 'Available').length,
                shortfallLines: lines.filter((l) => l.status === 'Shortfall').length,
                stage: bomStage(lines),
            });
        }
        return out;
    }

    // --- Goods Receipt (GRN) ---

    async createGRN(purchaseOrderId: string, receivedBy: string, deliveryNoteRef: string): Promise<GRN> {
        const grn = this.grnRepository.create({
            purchaseOrderId,
            receivedBy,
            deliveryNoteRef,
            status: GRNStatus.PENDING_QC,
        });
        return this.grnRepository.save(grn);
    }

    async updateQCStatus(grnId: string, passed: boolean, notes: string): Promise<GRN> {
        const grn = await this.grnRepository.findOne({ where: { id: grnId } });
        if (!grn) throw new NotFoundException('GRN not found');

        grn.qcPassed = passed;
        grn.qcNotes = notes;
        grn.status = passed ? GRNStatus.COMPLETED : GRNStatus.REJECTED;

        return this.grnRepository.save(grn);
    }
}
