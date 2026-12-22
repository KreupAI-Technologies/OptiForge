import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { assertNotOwnRecord } from '../../../common/approvals/segregation-of-duties';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { FreightCharge, TransportCompany } from '../entities';
import { CreateFreightChargeDto, UpdateFreightChargeDto, FreightChargeResponseDto } from '../dto';

/** Estimated against actual cost of the charges that have an actual amount. */
export function freightAnalysis(
  charges: Pick<FreightCharge, 'chargeType' | 'totalAmount' | 'actualAmount'>[],
) {
  const billed = charges.filter((c) => Number(c.actualAmount) > 0);
  const byType = new Map<string, { estimated: number; actual: number }>();
  for (const c of billed) {
    const row = byType.get(c.chargeType) ?? { estimated: 0, actual: 0 };
    row.estimated += Number(c.totalAmount) || 0;
    row.actual += Number(c.actualAmount);
    byType.set(c.chargeType, row);
  }
  const rows = [...byType].map(([category, row]) => ({ category, ...row }));
  const totalEstimated = rows.reduce((sum, r) => sum + r.estimated, 0);
  const totalActual = rows.reduce((sum, r) => sum + r.actual, 0);
  const variance = totalActual - totalEstimated;
  return {
    totalEstimated,
    totalActual,
    variance,
    variancePercentage: totalEstimated ? Math.round((variance / totalEstimated) * 1000) / 10 : 0,
    topVariances: rows
      .sort((a, b) => Math.abs(b.actual - b.estimated) - Math.abs(a.actual - a.estimated))
      .slice(0, 5),
  };
}

@Injectable()
export class FreightChargeService {
  constructor(
    @InjectRepository(FreightCharge)
    private readonly freightChargeRepository: Repository<FreightCharge>,
  ) {}

  /** The carrier's name, kept on the charge so audits and lists can show it. */
  private async carrierName(transportCompanyId?: string | null): Promise<string | undefined> {
    if (!transportCompanyId) return undefined;
    const carrier = await this.freightChargeRepository.manager.findOne(TransportCompany, {
      where: { id: transportCompanyId },
    });
    if (!carrier) throw new BadRequestException(`Unknown carrier ${transportCompanyId}`);
    return carrier.companyName;
  }

  async create(createDto: CreateFreightChargeDto): Promise<FreightChargeResponseDto> {
    // Calculate amounts
    const amountAfterDiscount = createDto.baseAmount - (createDto.discountAmount || 0);
    const taxAmount = amountAfterDiscount * ((createDto.taxPercentage || 0) / 100);
    const totalAmount = amountAfterDiscount + taxAmount;

    const freightCharge = this.freightChargeRepository.create({
      ...createDto,
      amountAfterDiscount,
      taxAmount,
      totalAmount,
      actualAmount: createDto.actualAmount || 0,
      variance: freightVariance(totalAmount, createDto.actualAmount),
      transportCompanyName: await this.carrierName(createDto.transportCompanyId),
    });

    const saved = await this.freightChargeRepository.save(freightCharge);
    return this.mapToResponseDto(saved);
  }

  async findAll(filters?: any): Promise<FreightChargeResponseDto[]> {
    const query = this.freightChargeRepository.createQueryBuilder('charge');

    if (filters?.shipmentId) {
      query.andWhere('charge.shipmentId = :shipmentId', {
        shipmentId: filters.shipmentId,
      });
    }

    if (filters?.tripId) {
      query.andWhere('charge.tripId = :tripId', { tripId: filters.tripId });
    }

    if (filters?.chargeType) {
      query.andWhere('charge.chargeType = :chargeType', {
        chargeType: filters.chargeType,
      });
    }

    query.orderBy('charge.createdAt', 'DESC');
    const charges = await query.getMany();
    return charges.map((c) => this.mapToResponseDto(c));
  }

  async analysis() {
    return freightAnalysis(await this.freightChargeRepository.find());
  }

  async findOne(id: string): Promise<FreightChargeResponseDto> {
    const freightCharge = await this.freightChargeRepository.findOne({
      where: { id },
    });

    if (!freightCharge) {
      throw new NotFoundException(`Freight Charge with ID ${id} not found`);
    }

    return this.mapToResponseDto(freightCharge);
  }

  async update(id: string, updateDto: UpdateFreightChargeDto): Promise<FreightChargeResponseDto> {
    const freightCharge = await this.freightChargeRepository.findOne({
      where: { id },
    });

    if (!freightCharge) {
      throw new NotFoundException(`Freight Charge with ID ${id} not found`);
    }

    Object.assign(freightCharge, updateDto);
    if (updateDto.transportCompanyId !== undefined) {
      freightCharge.transportCompanyName = (await this.carrierName(
        updateDto.transportCompanyId,
      )) as string;
    }

    // Recalculate amounts
    const amountAfterDiscount = freightCharge.baseAmount - (freightCharge.discountAmount || 0);
    const taxAmount = amountAfterDiscount * ((freightCharge.taxPercentage || 0) / 100);
    freightCharge.amountAfterDiscount = amountAfterDiscount;
    freightCharge.taxAmount = taxAmount;
    freightCharge.totalAmount = amountAfterDiscount + taxAmount;
    freightCharge.variance = freightVariance(freightCharge.totalAmount, freightCharge.actualAmount);

    const updated = await this.freightChargeRepository.save(freightCharge);
    return this.mapToResponseDto(updated);
  }

  async remove(id: string): Promise<void> {
    const freightCharge = await this.freightChargeRepository.findOne({
      where: { id },
    });

    if (!freightCharge) {
      throw new NotFoundException(`Freight Charge with ID ${id} not found`);
    }

    await this.freightChargeRepository.remove(freightCharge);
  }

  async calculateCharges(shipmentId: string): Promise<any> {
    const charges = await this.freightChargeRepository.find({
      where: { shipmentId },
    });

    const totalBaseAmount = charges.reduce((sum, c) => sum + Number(c.baseAmount), 0);
    const totalDiscount = charges.reduce((sum, c) => sum + Number(c.discountAmount), 0);
    const totalTax = charges.reduce((sum, c) => sum + Number(c.taxAmount), 0);
    const totalAmount = charges.reduce((sum, c) => sum + Number(c.totalAmount), 0);

    return {
      shipmentId,
      totalBaseAmount,
      totalDiscount,
      totalTax,
      totalAmount,
      charges: charges.map((c) => this.mapToResponseDto(c)),
    };
  }

  async getShipmentCharges(shipmentId: string): Promise<FreightChargeResponseDto[]> {
    const charges = await this.freightChargeRepository.find({
      where: { shipmentId },
      order: { createdAt: 'ASC' },
    });
    return charges.map((c) => this.mapToResponseDto(c));
  }

  /**
   * Approve a freight charge / carrier quote for billing. Another user than
   * the one who raised it approves; an approved charge is not approved twice.
   */
  /**
   * Records what the carrier billed for a charge (its invoice). The variance
   * is billed minus expected: positive = overbilled, negative = underbilled.
   */
  async recordBill(
    id: string,
    bill: { invoiceNumber: string; invoiceDate?: string; billedAmount: number },
  ): Promise<FreightChargeResponseDto> {
    const charge = await this.freightChargeRepository.findOne({ where: { id } });
    if (!charge) {
      throw new NotFoundException(`Freight Charge with ID ${id} not found`);
    }
    if (charge.isApproved) {
      throw new BadRequestException(
        'This charge is already approved; its bill can no longer change',
      );
    }
    charge.invoiceNumber = bill.invoiceNumber.trim();
    charge.invoiceDate = bill.invoiceDate ? new Date(bill.invoiceDate) : new Date();
    charge.actualAmount = Math.round(Number(bill.billedAmount) * 100) / 100;
    charge.variance = freightVariance(charge.totalAmount, charge.actualAmount);
    charge.updatedBy = TenantContext.current()?.username ?? charge.updatedBy;
    return this.mapToResponseDto(await this.freightChargeRepository.save(charge));
  }

  async approve(id: string): Promise<FreightChargeResponseDto> {
    const charge = await this.freightChargeRepository.findOne({ where: { id } });
    if (!charge) {
      throw new NotFoundException(`Freight Charge with ID ${id} not found`);
    }
    if (charge.isApproved) {
      throw new BadRequestException(`Freight Charge ${id} is already approved`);
    }
    assertNotOwnRecord(charge as unknown as Record<string, unknown>);
    charge.isApproved = true;
    charge.approvedBy = TenantContext.current()?.username ?? 'system';
    charge.approvedAt = new Date();
    return this.mapToResponseDto(await this.freightChargeRepository.save(charge));
  }

  private mapToResponseDto(freightCharge: FreightCharge): FreightChargeResponseDto {
    return {
      ...freightCharge,
    } as FreightChargeResponseDto;
  }
}

/** Billed minus expected, 0 until the carrier's bill is recorded. */
export function freightVariance(
  expected: number | string | null | undefined,
  billed: number | string | null | undefined,
): number {
  const b = Number(billed) || 0;
  if (b <= 0) return 0;
  return Math.round((b - (Number(expected) || 0)) * 100) / 100;
}
