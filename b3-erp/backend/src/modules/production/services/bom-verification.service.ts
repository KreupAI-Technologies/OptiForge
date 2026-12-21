import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BomVerification } from '../entities/bom-verification.entity';
import { BOM } from '../entities/bom.entity';
import { BOMItem, SupplyType } from '../entities/bom-item.entity';
import { ProductionPlanningActionsService } from './production-planning-actions.service';

@Injectable()
export class BomVerificationService {
  constructor(
    @InjectRepository(BomVerification)
    private readonly repo: Repository<BomVerification>,
    @InjectRepository(BOM)
    private readonly bomRepo: Repository<BOM>,
    @InjectRepository(BOMItem)
    private readonly bomItemRepo: Repository<BOMItem>,
    private readonly planningActions: ProductionPlanningActionsService,
  ) {}

  /**
   * Hands a verified BOM to procurement: raises one purchase requisition for
   * its purchased components (one BOM base quantity) and marks the
   * verification as submitted.
   */
  async submitToProcurement(
    id: string,
  ): Promise<{ verification: BomVerification; requisitions: any[] }> {
    const verification = await this.findOne(id);
    if (verification.status !== 'Verified') {
      throw new BadRequestException('Only a verified BOM can be submitted to procurement');
    }
    if (verification.submittedToProcurement) {
      throw new BadRequestException('This BOM has already been submitted to procurement');
    }
    if (!verification.bomCode) {
      throw new BadRequestException('The verification is not linked to a BOM code');
    }
    const bom = await this.bomRepo.findOne({
      where: { bomCode: verification.bomCode },
      order: { version: 'DESC' },
    });
    if (!bom) {
      throw new NotFoundException(`BOM ${verification.bomCode} not found`);
    }
    const items = (await this.bomItemRepo.find({ where: { bomId: bom.id } })).filter(
      (i) => !i.supplyType || i.supplyType === SupplyType.PURCHASE,
    );
    if (items.length === 0) {
      throw new BadRequestException(`BOM ${bom.bomCode} has no purchased components`);
    }
    const requisitions = await this.planningActions.createBulkRequisitions({
      sourceReference: `BOM ${bom.bomCode}`,
      department: 'Production',
      items: items.map((i) => ({
        itemId: i.itemId,
        itemCode: i.itemCode,
        itemName: i.itemName,
        uom: i.uom,
        quantity: Number(i.netQuantity) || Number(i.quantity) || 0,
        estimatedUnitPrice: Number(i.unitCost) || undefined,
      })),
    });
    verification.submittedToProcurement = true;
    return { verification: await this.repo.save(verification), requisitions };
  }

  async create(createDto: Partial<BomVerification>): Promise<BomVerification> {
    const entity = this.repo.create(createDto);
    return this.repo.save(entity);
  }

  async findAll(filters?: { status?: string }): Promise<BomVerification[]> {
    const query = this.repo.createQueryBuilder('b');
    if (filters?.status) {
      query.andWhere('b.status = :status', { status: filters.status });
    }
    query.orderBy('b.createdAt', 'DESC');
    return query.getMany();
  }

  async findOne(id: string): Promise<BomVerification> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity) {
      throw new NotFoundException(`BOM verification with ID ${id} not found`);
    }
    return entity;
  }

  async update(id: string, updateDto: Partial<BomVerification>): Promise<BomVerification> {
    const entity = await this.findOne(id);
    Object.assign(entity, updateDto);
    return this.repo.save(entity);
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    await this.repo.remove(entity);
  }
}
