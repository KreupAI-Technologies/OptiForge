import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SparePart } from '../entities/spare-part.entity';
import { PartsMovementService } from './parts-movement.service';
import { SparePartStockService } from './spare-part-stock.service';

@Injectable()
export class AfterSalesService {
  constructor(
    @InjectRepository(SparePart)
    private readonly partsRepository: Repository<SparePart>,
    private readonly partsMovement: PartsMovementService,
    private readonly partStock: SparePartStockService,
  ) {}

  // Spare Parts methods
  async findAllParts(filters?: { category?: string; search?: string }): Promise<SparePart[]> {
    const query = this.partsRepository.createQueryBuilder('part');

    if (filters?.category) {
      query.andWhere('part.category = :category', { category: filters.category });
    }

    if (filters?.search) {
      query.andWhere('(part.name ILIKE :search OR part.partNumber ILIKE :search)', {
        search: `%${filters.search}%`,
      });
    }

    query.andWhere('part.isActive = true');
    return query.getMany();
  }

  /**
   * Raises a real spare-part requisition (SPR-YYYYMM-NNNNN) for a customer
   * order. It used to answer "success" with a random SP-ORD id and record
   * nothing. Stock is checked, not issued: what inventory holds of the
   * part's linked item ships now, the rest is back-ordered at the part's
   * lead time (an unlinked part has no stock).
   */
  async orderSparePart(
    body: {
      partId: string;
      quantity: number;
      customerId: string;
      customerName?: string;
      serviceRequestId?: string;
    },
    actor?: string,
  ): Promise<any> {
    const quantity = Number(body?.quantity);
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new BadRequestException('quantity must be a whole number above zero');
    }
    if (!body?.partId) {
      throw new BadRequestException('partId is required');
    }
    if (!body?.customerId) {
      throw new BadRequestException('customerId is required');
    }

    const part = await this.partsRepository.findOne({ where: { id: body.partId } });
    if (!part || !part.isActive) {
      throw new NotFoundException('Spare part not found');
    }
    const onHand = part.itemId
      ? ((await this.partStock.onHand([part.itemId])).get(part.itemId) ?? 0)
      : 0;

    return this.partsRepository.manager.transaction(async (m) => {
      const inStock = Math.max(0, Math.min(onHand, quantity));
      const backorder = quantity - inStock;
      const unit = Number(part.price) || 0;
      const leadDays = backorder > 0 ? Number(part.leadTimeDays) || 0 : 0;
      const estimatedDelivery = new Date(Date.now() + 86_400_000 * leadDays);
      const totalAmount = Math.round(unit * quantity * 100) / 100;

      const row = await this.partsMovement.createWithin(
        m,
        'requisition',
        {
          status: 'submitted',
          requestDate: new Date().toISOString().slice(0, 10),
          requiredDate: estimatedDelivery.toISOString().slice(0, 10),
          requestedBy: actor,
          department: 'Customer order',
          customerId: body.customerId,
          customerName: body.customerName,
          serviceRequestId: body.serviceRequestId,
          totalValue: totalAmount,
          items: [
            {
              partId: part.id,
              partNumber: part.partNumber,
              partName: part.name,
              category: part.category,
              requestedQuantity: quantity,
              approvedQuantity: 0,
              receivedQuantity: 0,
              unitCost: unit,
              totalCost: totalAmount,
              itemCode: part.itemCode ?? null,
              currentStock: onHand,
              fromStock: inStock,
              backorder,
              status: 'pending',
            },
          ],
        },
        actor,
      );

      return {
        success: true,
        orderId: row.id,
        orderNumber: row.reference,
        partName: part.name,
        quantity,
        fromStock: inStock,
        backorder,
        estimatedDelivery,
        totalAmount,
        status: row.status,
      };
    });
  }
}
