
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { assertNotOwnRecord } from '../../../common/approvals/segregation-of-duties';

const actor = () => {
    const c = TenantContext.current();
    return c?.userId ?? c?.username ?? 'system';
};
const LOCKED = new Set(['pending_approval', 'approved']);
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BOQ } from '../../project/entities/boq.entity';
import { BOQItem } from '../../project/entities/boq-item.entity';
import { Item } from '../../core/entities/item.entity';

@Injectable()
export class BOQService {
    constructor(
        @InjectRepository(BOQ)
        private boqRepository: Repository<BOQ>,
        @InjectRepository(BOQItem)
        private boqItemRepository: Repository<BOQItem>,
        @InjectRepository(Item)
        private itemRepository: Repository<Item>,
    ) { }

    async createBOQ(data: Partial<BOQ>): Promise<BOQ> {
        if (!data.projectId) throw new BadRequestException('projectId is required');
        // Lines sent with the BOQ are priced like lines added later.
        const items = Array.isArray(data.items) ? data.items.map((i) => this.priced(i)) : undefined;
        const boq = this.boqRepository.create({
            ...data,
            ...(items ? { items: items as BOQItem[] } : {}),
            status: 'draft',
            totalAmount: items ? Math.round(items.reduce((sum, i) => sum + Number(i.amount ?? 0), 0) * 100) / 100 : 0,
            createdBy: actor(),
            approvedBy: null,
            approvedAt: null,
        });
        return this.boqRepository.save(boq);
    }

    /** Only a draft or rejected BOQ can be edited. */
    private async editable(boqId: string): Promise<BOQ> {
        const boq = await this.getBOQ(boqId);
        if (LOCKED.has(boq.status)) {
            throw new ConflictException(`BOQ is ${boq.status.replace('_', ' ')}; it can no longer be edited.`);
        }
        return boq;
    }

    private priced<T extends Partial<BOQItem>>(item: T): T {
        const quantity = Number(item.quantity ?? 0);
        const rate = Number(item.rate ?? 0);
        return { ...item, quantity, rate, amount: Math.round(quantity * rate * 100) / 100 };
    }

    /** Send for approval: needs at least one line. */
    async submit(boqId: string): Promise<BOQ> {
        const boq = await this.editable(boqId);
        if (!boq.items?.length) throw new BadRequestException('Add at least one line item before submitting.');
        boq.status = 'pending_approval';
        boq.rejectionReason = null;
        return this.boqRepository.save(boq);
    }

    /** Approve a submitted BOQ. Separation of duties: its creator cannot approve it. */
    async approve(boqId: string): Promise<BOQ> {
        const boq = await this.getBOQ(boqId);
        if (boq.status !== 'pending_approval') {
            throw new ConflictException('Only a BOQ pending approval can be approved; submit it first.');
        }
        assertNotOwnRecord(boq as unknown as Record<string, unknown>);
        boq.status = 'approved';
        boq.approvedBy = actor();
        boq.approvedAt = new Date();
        return this.boqRepository.save(boq);
    }

    async reject(boqId: string, reason: string): Promise<BOQ> {
        if (!reason?.trim()) throw new BadRequestException('A rejection needs a reason.');
        const boq = await this.getBOQ(boqId);
        if (boq.status !== 'pending_approval') {
            throw new ConflictException('Only a BOQ pending approval can be rejected.');
        }
        assertNotOwnRecord(boq as unknown as Record<string, unknown>);
        boq.status = 'rejected';
        boq.rejectionReason = reason.trim();
        return this.boqRepository.save(boq);
    }

    async getProjectBOQ(projectId: string): Promise<BOQ[]> {
        return this.boqRepository.find({
            where: { projectId },
            relations: ['items'],
            order: { createdAt: 'DESC' },
        });
    }

    async getBOQ(id: string): Promise<BOQ> {
        const boq = await this.boqRepository.findOne({
            where: { id },
            relations: ['items'],
        });

        if (!boq) {
            throw new NotFoundException(`BOQ with ID ${id} not found`);
        }

        return boq;
    }

    async addItem(boqId: string, itemData: Partial<BOQItem>): Promise<BOQItem> {
        await this.editable(boqId);
        const item = this.boqItemRepository.create({
            ...this.priced(itemData),
            boq: { id: boqId } as any,
        });

        const savedItem = await this.boqItemRepository.save(item);

        // Update total amount
        await this.calculateTotal(boqId);

        return savedItem;
    }

    async updateItem(itemId: string, itemData: Partial<BOQItem>): Promise<BOQItem> {
        const item = await this.boqItemRepository.findOne({ where: { id: itemId }, relations: ['boq'] });
        if (!item) {
            throw new NotFoundException(`BOQ Item with ID ${itemId} not found`);
        }

        await this.editable(item.boq.id);
        Object.assign(item, this.priced({ quantity: item.quantity, rate: item.rate, ...itemData }));
        const savedItem = await this.boqItemRepository.save(item);

        // Update total amount
        await this.calculateTotal(item.boq.id);

        return savedItem;
    }

    async removeItem(itemId: string): Promise<void> {
        const item = await this.boqItemRepository.findOne({ where: { id: itemId }, relations: ['boq'] });
        if (!item) {
            throw new NotFoundException(`BOQ Item with ID ${itemId} not found`);
        }

        const boqId = item.boq.id;
        await this.editable(boqId);
        await this.boqItemRepository.remove(item);

        // Update total amount
        await this.calculateTotal(boqId);
    }

    private async calculateTotal(boqId: string): Promise<void> {
        const boq = await this.getBOQ(boqId);
        const total = boq.items.reduce((sum, item) => sum + Number(item.amount), 0);

        boq.totalAmount = total;
        await this.boqRepository.save(boq);
    }

    async syncWithInventory(boqId: string): Promise<BOQItem[]> {
        const boqItems = await this.boqItemRepository.find({ where: { boq: { id: boqId } } });

        for (const boqItem of boqItems) {
            const where: Array<Record<string, string>> = [];
            if (boqItem.itemCode) where.push({ itemCode: boqItem.itemCode });
            if (boqItem.description) where.push({ itemName: boqItem.description });
            if (!where.length) continue;
            const item = await this.itemRepository.findOne({ where });

            if (item) {
                boqItem.itemId = item.id;
                boqItem.itemCode = item.itemCode;
                boqItem.itemName = item.itemName;
                await this.boqItemRepository.save(boqItem);
            }
        }

        return this.boqItemRepository.find({ where: { boq: { id: boqId } }, relations: ['item'] });
    }

    async bulkCreateItems(boqId: string, items: Partial<BOQItem>[]): Promise<BOQItem[]> {
        await this.editable(boqId);
        const entities: any[] = items.map(item => this.boqItemRepository.create({
            ...this.priced(item),
            boq: { id: boqId } as any,
        }));
        const saved = await this.boqItemRepository.save(entities) as BOQItem[];
        await this.calculateTotal(boqId);
        return saved;
    }
}
