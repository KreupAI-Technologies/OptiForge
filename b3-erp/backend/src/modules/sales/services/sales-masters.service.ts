import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { nextDocumentNumberPrisma } from '../../../common/numbering';

@Injectable()
export class SalesMastersService {
    constructor(private prisma: PrismaService) { }

    private generateNumber(prefix: string, counter: number): string {
        const year = new Date().getFullYear();
        return `${prefix}-${year}-${String(counter).padStart(5, '0')}`;
    }

    // Sales invoices are finance invoices (finance/invoices): they post to the
    // ledger and payments settle them. The separate Prisma invoice store that
    // never reached the ledger was removed (GAP-23).

    // ============================================================================
    // DELIVERY NOTES
    // ============================================================================

    async findAllDeliveryNotes(companyId: string, filters?: {
        status?: string;
        customerId?: string;
        orderId?: string;
        dateFrom?: string;
        dateTo?: string;
        search?: string;
    }) {
        const where: any = { companyId };

        if (filters?.status) where.status = filters.status;
        if (filters?.customerId) where.customerId = filters.customerId;
        if (filters?.orderId) where.orderId = filters.orderId;
        if (filters?.dateFrom) where.deliveryDate = { ...where.deliveryDate, gte: new Date(filters.dateFrom) };
        if (filters?.dateTo) where.deliveryDate = { ...where.deliveryDate, lte: new Date(filters.dateTo) };
        if (filters?.search) {
            where.OR = [
                { deliveryNoteNumber: { contains: filters.search, mode: 'insensitive' } },
                { customerName: { contains: filters.search, mode: 'insensitive' } },
            ];
        }

        const data = await this.prisma.deliveryNote.findMany({
            where,
            include: { items: true },
            orderBy: { createdAt: 'desc' },
        });

        return { data, total: data.length };
    }

    async findDeliveryNoteById(id: string) {
        const note = await this.prisma.deliveryNote.findUnique({
            where: { id },
            include: { items: true },
        });
        if (!note) throw new NotFoundException('Delivery note not found');
        return note;
    }

    async createDeliveryNote(data: any) {
        const deliveryNoteNumber = await nextDocumentNumberPrisma(this.prisma, 'DeliveryNote', 'deliveryNoteNumber', {
            companyId: data.companyId,
            format: (next) => this.generateNumber('DN', next),
        });

        const items = data.items?.map((item: any, index: number) => ({
            lineNumber: index + 1,
            ...item,
        })) || [];

        return this.prisma.deliveryNote.create({
            data: {
                ...data,
                deliveryNoteNumber,
                totalItems: items.length,
                totalDeliveredQty: items.reduce((sum: number, item: any) => sum + item.deliveredQuantity, 0),
                items: { create: items },
            },
            include: { items: true },
        });
    }

    async updateDeliveryNote(id: string, data: any) {
        // Lines carry no company: check the parent is ours before touching them.
        await this.findDeliveryNoteById(id);
        const { items, ...noteData } = data;

        if (items) {
            await this.prisma.deliveryNoteItem.deleteMany({ where: { deliveryNoteId: id } });

            const newItems = items.map((item: any, index: number) => ({
                deliveryNoteId: id,
                lineNumber: index + 1,
                ...item,
            }));

            await this.prisma.deliveryNoteItem.createMany({ data: newItems });

            noteData.totalItems = newItems.length;
            noteData.totalDeliveredQty = newItems.reduce((sum: number, item: any) => sum + item.deliveredQuantity, 0);
        }

        return this.prisma.deliveryNote.update({
            where: { id },
            data: noteData,
            include: { items: true },
        });
    }

    async issueDeliveryNote(id: string) {
        return this.updateDeliveryNote(id, { status: 'issued' });
    }

    async acknowledgeDeliveryNote(id: string, receivedBy: string, signatureUrl?: string) {
        return this.prisma.deliveryNote.update({
            where: { id },
            data: {
                status: 'acknowledged',
                receivedBy,
                receivedDate: new Date(),
                signatureUrl,
            },
        });
    }

    async deleteDeliveryNote(id: string) {
        const note = await this.findDeliveryNoteById(id);
        if (note.status !== 'draft') {
            throw new BadRequestException('Only draft delivery notes can be deleted');
        }
        await this.prisma.deliveryNote.delete({ where: { id } });
    }

    // ============================================================================
    // SHIPMENTS
    // ============================================================================

    async findAllShipments(companyId: string, filters?: {
        status?: string;
        customerId?: string;
        orderId?: string;
        carrier?: string;
        search?: string;
    }) {
        const where: any = { companyId };

        if (filters?.status) where.status = filters.status;
        if (filters?.customerId) where.customerId = filters.customerId;
        if (filters?.orderId) where.orderId = filters.orderId;
        if (filters?.carrier) where.carrier = filters.carrier;
        if (filters?.search) {
            where.OR = [
                { shipmentNumber: { contains: filters.search, mode: 'insensitive' } },
                { trackingNumber: { contains: filters.search, mode: 'insensitive' } },
            ];
        }

        return this.prisma.shipment.findMany({
            where,
            include: { trackingHistory: true, deliveryNotes: true },
            orderBy: { createdAt: 'desc' },
        });
    }

    async findShipmentById(id: string) {
        const shipment = await this.prisma.shipment.findUnique({
            where: { id },
            include: { trackingHistory: true, deliveryNotes: true },
        });
        if (!shipment) throw new NotFoundException('Shipment not found');
        return shipment;
    }

    async createShipment(data: any) {
        const shipmentNumber = await nextDocumentNumberPrisma(this.prisma, 'Shipment', 'shipmentNumber', {
            companyId: data.companyId,
            format: (next) => this.generateNumber('SHP', next),
        });

        return this.prisma.shipment.create({
            data: {
                ...data,
                shipmentNumber,
            },
        });
    }

    async updateShipment(id: string, data: any) {
        return this.prisma.shipment.update({
            where: { id },
            data,
            include: { trackingHistory: true },
        });
    }

    async addTrackingEvent(shipmentId: string, data: {
        status: string;
        statusDescription?: string;
        location?: string;
        notes?: string;
        updatedBy?: string;
    }) {
        await this.findShipmentById(shipmentId); // tracking rows carry no company
        const tracking = await this.prisma.shipmentTracking.create({
            data: {
                shipmentId,
                ...data,
            },
        });

        await this.prisma.shipment.update({
            where: { id: shipmentId },
            data: { status: data.status },
        });

        return tracking;
    }

    async deleteShipment(id: string) {
        const shipment = await this.findShipmentById(id);
        if (shipment.status !== 'pending') {
            throw new BadRequestException('Only pending shipments can be deleted');
        }
        await this.prisma.shipment.delete({ where: { id } });
    }

    // ============================================================================
    // SALES RETURNS
    // ============================================================================

    async findAllReturns(companyId: string, filters?: {
        status?: string;
        customerId?: string;
        orderId?: string;
        returnType?: string;
        search?: string;
    }) {
        const where: any = { companyId };

        if (filters?.status) where.status = filters.status;
        if (filters?.customerId) where.customerId = filters.customerId;
        if (filters?.orderId) where.orderId = filters.orderId;
        if (filters?.returnType) where.returnType = filters.returnType;
        if (filters?.search) {
            where.OR = [
                { returnNumber: { contains: filters.search, mode: 'insensitive' } },
                { customerName: { contains: filters.search, mode: 'insensitive' } },
            ];
        }

        return this.prisma.salesReturn.findMany({
            where,
            include: { items: true },
            orderBy: { createdAt: 'desc' },
        });
    }

    async findReturnById(id: string) {
        const salesReturn = await this.prisma.salesReturn.findUnique({
            where: { id },
            include: { items: true },
        });
        if (!salesReturn) throw new NotFoundException('Sales return not found');
        return salesReturn;
    }

    async createReturn(data: any) {
        const returnNumber = await nextDocumentNumberPrisma(this.prisma, 'SalesReturn', 'returnNumber', {
            companyId: data.companyId,
            format: (next) => this.generateNumber('RET', next),
        });
        const raNumber = await nextDocumentNumberPrisma(this.prisma, 'SalesReturn', 'raNumber', {
            companyId: data.companyId,
            format: (next) => this.generateNumber('RA', next),
        });

        const items = data.items?.map((item: any, index: number) => ({
            lineNumber: index + 1,
            ...item,
            lineTotal: item.returnQuantity * item.unitPrice,
            refundAmount: item.returnQuantity * item.unitPrice,
        })) || [];

        const subtotal = items.reduce((sum: number, item: any) => sum + item.lineTotal, 0);
        const totalRefundAmount = subtotal - (data.restockingFee || 0) + (data.shippingRefund || 0);

        return this.prisma.salesReturn.create({
            data: {
                ...data,
                returnNumber,
                raNumber,
                raExpiryDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
                subtotal,
                totalRefundAmount,
                items: { create: items },
            },
            include: { items: true },
        });
    }

    async updateReturn(id: string, data: any) {
        // Lines carry no company: check the parent is ours before touching them.
        await this.findReturnById(id);
        const { items, ...returnData } = data;

        if (items) {
            await this.prisma.salesReturnItem.deleteMany({ where: { returnId: id } });

            const newItems = items.map((item: any, index: number) => ({
                returnId: id,
                lineNumber: index + 1,
                ...item,
                lineTotal: item.returnQuantity * item.unitPrice,
                refundAmount: item.returnQuantity * item.unitPrice,
            }));

            await this.prisma.salesReturnItem.createMany({ data: newItems });

            const subtotal = newItems.reduce((sum: number, item: any) => sum + item.lineTotal, 0);
            returnData.subtotal = subtotal;
            returnData.totalRefundAmount = subtotal - (returnData.restockingFee || 0) + (returnData.shippingRefund || 0);
        }

        return this.prisma.salesReturn.update({
            where: { id },
            data: returnData,
            include: { items: true },
        });
    }

    async approveReturn(id: string, userId?: string) {
        return this.prisma.salesReturn.update({
            where: { id },
            data: {
                status: 'approved',
                approvedAt: new Date(),
                approvedBy: userId,
            },
        });
    }

    async rejectReturn(id: string, reason: string, userId?: string) {
        return this.prisma.salesReturn.update({
            where: { id },
            data: {
                status: 'rejected',
                rejectedAt: new Date(),
                rejectionReason: reason,
            },
        });
    }

    async receiveReturn(id: string, userId?: string) {
        return this.prisma.salesReturn.update({
            where: { id },
            data: {
                status: 'received',
                receivedAt: new Date(),
                receivedBy: userId,
            },
        });
    }

    async completeReturn(id: string, refundData?: { refundMethod?: string; refundReference?: string }) {
        return this.prisma.salesReturn.update({
            where: { id },
            data: {
                status: 'completed',
                completedAt: new Date(),
                refundStatus: 'completed',
                refundedAt: new Date(),
                ...refundData,
            },
        });
    }

    async deleteReturn(id: string) {
        const salesReturn = await this.findReturnById(id);
        if (salesReturn.status !== 'pending') {
            throw new BadRequestException('Only pending returns can be deleted');
        }
        await this.prisma.salesReturn.delete({ where: { id } });
    }

    // ============================================================================
    // SALES PRICING
    // ============================================================================

    async findAllPricing(companyId: string, filters?: {
        pricingType?: string;
        itemId?: string;
        customerId?: string;
        isActive?: boolean;
    }) {
        const where: any = { companyId };

        if (filters?.pricingType) where.pricingType = filters.pricingType;
        if (filters?.itemId) where.itemId = filters.itemId;
        if (filters?.customerId) where.customerId = filters.customerId;
        if (filters?.isActive !== undefined) where.isActive = filters.isActive;

        return this.prisma.salesPricing.findMany({
            where,
            orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
        });
    }

    async createPricing(data: any) {
        const finalPrice = data.discountType === 'percentage'
            ? data.basePrice * (1 - data.discountValue / 100)
            : data.basePrice - (data.discountValue || 0);

        return this.prisma.salesPricing.create({
            data: {
                ...data,
                finalPrice,
            },
        });
    }

    async updatePricing(id: string, data: any) {
        if (data.basePrice || data.discountType || data.discountValue) {
            const existing = await this.prisma.salesPricing.findUnique({ where: { id } });
            const basePrice = data.basePrice || existing?.basePrice || 0;
            const discountType = data.discountType || existing?.discountType;
            const discountValue = data.discountValue ?? existing?.discountValue ?? 0;

            data.finalPrice = discountType === 'percentage'
                ? basePrice * (1 - discountValue / 100)
                : basePrice - discountValue;
        }

        return this.prisma.salesPricing.update({
            where: { id },
            data,
        });
    }

    async deletePricing(id: string) {
        await this.prisma.salesPricing.delete({ where: { id } });
    }

    // ============================================================================
    // SALES PROMOTIONS
    // ============================================================================

    async findAllPromotions(companyId: string, filters?: {
        isActive?: boolean;
        promotionType?: string;
    }) {
        const where: any = { companyId };

        if (filters?.isActive !== undefined) where.isActive = filters.isActive;
        if (filters?.promotionType) where.promotionType = filters.promotionType;

        return this.prisma.salesPromotion.findMany({
            where,
            orderBy: { createdAt: 'desc' },
        });
    }

    async findPromotionByCode(code: string, companyId: string) {
        return this.prisma.salesPromotion.findUnique({
            where: { promotionCode_companyId: { promotionCode: code, companyId } },
        });
    }

    async createPromotion(data: any) {
        return this.prisma.salesPromotion.create({ data });
    }

    async updatePromotion(id: string, data: any) {
        return this.prisma.salesPromotion.update({
            where: { id },
            data,
        });
    }

    async deletePromotion(id: string) {
        await this.prisma.salesPromotion.delete({ where: { id } });
    }

    // ============================================================================
    // SALES TARGETS
    // ============================================================================

    async findAllTargets(companyId: string, filters?: {
        targetType?: string;
        salesPersonId?: string;
        periodYear?: number;
        periodType?: string;
    }) {
        const where: any = { companyId };

        if (filters?.targetType) where.targetType = filters.targetType;
        if (filters?.salesPersonId) where.salesPersonId = filters.salesPersonId;
        if (filters?.periodYear) where.periodYear = filters.periodYear;
        if (filters?.periodType) where.periodType = filters.periodType;

        return this.prisma.salesTarget.findMany({
            where,
            orderBy: [{ periodYear: 'desc' }, { createdAt: 'desc' }],
        });
    }

    async createTarget(data: any) {
        return this.prisma.salesTarget.create({ data });
    }

    async updateTarget(id: string, data: any) {
        // Calculate achievements if actuals are updated
        const existing = await this.prisma.salesTarget.findUnique({ where: { id } });
        if (existing) {
            const revenueActual = data.revenueActual ?? existing.revenueActual;
            const ordersActual = data.ordersActual ?? existing.ordersActual;
            const newCustomersActual = data.newCustomersActual ?? existing.newCustomersActual;

            if (existing.revenueTarget > 0) {
                data.revenueAchievement = (revenueActual / existing.revenueTarget) * 100;
            }
            if (existing.ordersTarget > 0) {
                data.ordersAchievement = (ordersActual / existing.ordersTarget) * 100;
            }
            if (existing.newCustomersTarget > 0) {
                data.newCustomersAchievement = (newCustomersActual / existing.newCustomersTarget) * 100;
            }
        }

        return this.prisma.salesTarget.update({
            where: { id },
            data,
        });
    }

    async deleteTarget(id: string) {
        await this.prisma.salesTarget.delete({ where: { id } });
    }

    // ============================================================================
    // SALES ANALYTICS
    // ============================================================================

    async getAnalytics(companyId: string, dimension: string = 'monthly', dateRange?: {
        from?: string;
        to?: string;
    }) {
        const where: any = { companyId, dimension };

        if (dateRange?.from) where.dimensionDate = { ...where.dimensionDate, gte: new Date(dateRange.from) };
        if (dateRange?.to) where.dimensionDate = { ...where.dimensionDate, lte: new Date(dateRange.to) };

        return this.prisma.salesAnalytics.findMany({
            where,
            orderBy: { dimensionDate: 'desc' },
        });
    }

    async upsertAnalytics(data: any) {
        return this.prisma.salesAnalytics.upsert({
            where: {
                dimension_dimensionDate_companyId: {
                    dimension: data.dimension,
                    dimensionDate: new Date(data.dimensionDate),
                    companyId: data.companyId,
                },
            },
            update: data,
            create: data,
        });
    }

    // ============================================================================
    // SALES QUOTATIONS (Prisma)
    // ============================================================================

    async findAllQuotationsPrisma(companyId: string, filters?: {
        status?: string;
        customerId?: string;
        salesPersonId?: string;
        search?: string;
    }) {
        const where: any = { companyId };

        if (filters?.status) where.status = filters.status;
        if (filters?.customerId) where.customerId = filters.customerId;
        if (filters?.salesPersonId) where.salesPersonId = filters.salesPersonId;
        if (filters?.search) {
            where.OR = [
                { quotationNumber: { contains: filters.search, mode: 'insensitive' } },
                { customerName: { contains: filters.search, mode: 'insensitive' } },
            ];
        }

        return this.prisma.salesQuotation.findMany({
            where,
            include: { items: true },
            orderBy: { createdAt: 'desc' },
        });
    }

    async createQuotationPrisma(data: any) {
        const quotationNumber = await nextDocumentNumberPrisma(this.prisma, 'SalesQuotation', 'quotationNumber', {
            companyId: data.companyId,
            format: (next) => this.generateNumber('QT', next),
        });

        const items = data.items?.map((item: any, index: number) => {
            const lineTotal = item.quantity * item.unitPrice;
            const discountAmount = lineTotal * (item.discountPercent || 0) / 100;
            const taxableAmount = lineTotal - discountAmount;
            const taxAmount = taxableAmount * (item.taxRate || 0) / 100;
            return {
                lineNumber: index + 1,
                ...item,
                discountAmount,
                taxAmount,
                lineTotal: taxableAmount + taxAmount,
            };
        }) || [];

        const subtotal = items.reduce((sum: number, item: any) => sum + (item.quantity * item.unitPrice), 0);
        const discountAmount = items.reduce((sum: number, item: any) => sum + item.discountAmount, 0);
        const taxAmount = items.reduce((sum: number, item: any) => sum + item.taxAmount, 0);
        const totalAmount = subtotal - discountAmount + taxAmount;

        return this.prisma.salesQuotation.create({
            data: {
                ...data,
                quotationNumber,
                subtotal,
                discountAmount,
                taxAmount,
                totalAmount,
                items: { create: items },
            },
            include: { items: true },
        });
    }

    // ============================================================================
    // SALES ORDERS (Prisma)
    // ============================================================================

    async findAllOrdersPrisma(companyId: string, filters?: {
        status?: string;
        customerId?: string;
        salesPersonId?: string;
        orderType?: string;
        search?: string;
    }) {
        const where: any = { companyId };

        if (filters?.status) where.status = filters.status;
        if (filters?.customerId) where.customerId = filters.customerId;
        if (filters?.salesPersonId) where.salesPersonId = filters.salesPersonId;
        if (filters?.orderType) where.orderType = filters.orderType;
        if (filters?.search) {
            where.OR = [
                { orderNumber: { contains: filters.search, mode: 'insensitive' } },
                { customerName: { contains: filters.search, mode: 'insensitive' } },
            ];
        }

        return this.prisma.salesOrder.findMany({
            where,
            include: { items: true },
            orderBy: { createdAt: 'desc' },
        });
    }

    async findOrderByIdPrisma(id: string) {
        const order = await this.prisma.salesOrder.findUnique({
            where: { id },
            include: {
                items: { orderBy: { lineNumber: 'asc' } },
                invoices: true,
                deliveryNotes: true,
                shipments: true,
            },
        });
        if (!order) throw new NotFoundException(`Sales order ${id} not found`);
        return order;
    }

    async getOrderStatsPrisma(companyId: string) {
        const orders = await this.prisma.salesOrder.findMany({ where: { companyId } });
        const byStatus = (status: string) => orders.filter((o) => o.status === status).length;
        const totalRevenue = orders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
        const paidAmount = orders.reduce((sum, o) => sum + (o.paidAmount || 0), 0);
        return {
            totalOrders: orders.length,
            draftOrders: byStatus('draft'),
            pendingOrders: byStatus('pending'),
            confirmedOrders: byStatus('confirmed'),
            inProductionOrders: byStatus('in_production'),
            shippedOrders: byStatus('shipped'),
            deliveredOrders: byStatus('delivered'),
            cancelledOrders: byStatus('cancelled'),
            totalRevenue,
            averageOrderValue: orders.length ? totalRevenue / orders.length : 0,
            paidAmount,
            unpaidAmount: totalRevenue - paidAmount,
        };
    }

    async createOrderPrisma(data: any) {
        const orderNumber = await nextDocumentNumberPrisma(this.prisma, 'SalesOrder', 'orderNumber', {
            companyId: data.companyId,
            format: (next) => this.generateNumber('SO', next),
        });

        const items = data.items?.map((item: any, index: number) => {
            const lineTotal = item.quantity * item.unitPrice;
            const discountAmount = lineTotal * (item.discountPercent || 0) / 100;
            const taxableAmount = lineTotal - discountAmount;
            const taxAmount = taxableAmount * (item.taxRate || 0) / 100;
            return {
                lineNumber: index + 1,
                ...item,
                discountAmount,
                taxAmount,
                lineTotal: taxableAmount + taxAmount,
                pendingQuantity: item.quantity,
            };
        }) || [];

        const subtotal = items.reduce((sum: number, item: any) => sum + (item.quantity * item.unitPrice), 0);
        const discountAmount = items.reduce((sum: number, item: any) => sum + item.discountAmount, 0);
        const taxAmount = items.reduce((sum: number, item: any) => sum + item.taxAmount, 0);
        const totalAmount = subtotal - discountAmount + taxAmount;

        return this.prisma.salesOrder.create({
            data: {
                ...data,
                orderNumber,
                subtotal,
                discountAmount,
                taxAmount,
                totalAmount,
                balanceAmount: totalAmount,
                items: { create: items },
            },
            include: { items: true },
        });
    }
}
