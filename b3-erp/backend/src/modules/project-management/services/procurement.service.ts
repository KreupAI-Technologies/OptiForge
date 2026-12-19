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

        return details
            .map((d) => {
                const requiredQty = Number(d.quantity) || 0;
                const availableQty = Number(d.item?.currentStock) || 0;
                const shortfallQty = Math.max(0, requiredQty - availableQty);
                return {
                    id: d.id,
                    itemId: d.itemId,
                    name: d.item?.itemName ?? d.item?.itemDescription ?? 'Item',
                    category: d.item?.category ?? d.item?.itemType ?? 'General',
                    shortfallQty,
                    orderQty: shortfallQty,
                    unit: d.uom ?? d.item?.baseUOM ?? 'nos',
                    preferredVendor: d.item?.preferredVendorName ?? 'Generic',
                };
            })
            .filter((line) => line.shortfallQty > 0);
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
