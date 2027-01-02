import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ProjectTask } from '../entities/project-task.entity';
import { BOMHeader, BOMStatus } from '../entities/bom-header.entity';
import { BOMDetail } from '../entities/bom-detail.entity';
import { BOM, BOMStatus as ProductionBOMStatus } from '../../production/entities/bom.entity';
import { Item } from '../../core/entities/item.entity';
import { TenantContext } from '../../../common/tenancy/tenant-context';

@Injectable()
export class TechnicalDesignService {
  constructor(
    @InjectRepository(ProjectTask)
    private taskRepository: Repository<ProjectTask>,
    @InjectRepository(BOMHeader)
    private bomHeaderRepository: Repository<BOMHeader>,
    @InjectRepository(BOMDetail)
    private bomDetailRepository: Repository<BOMDetail>,
    @InjectRepository(Item)
    private itemRepository: Repository<Item>,
  ) {}

  // --- Timeline Tracking Logic ---

  async getAtRiskDesignTasks(projectId: string): Promise<ProjectTask[]> {
    const now = new Date();
    return this.taskRepository
      .createQueryBuilder('task')
      .where('task.projectId = :projectId', { projectId })
      .andWhere('task.targetCompletion < :now', { now })
      .andWhere('task.status != :completed', { completed: 'completed' })
      .getMany();
  }

  // --- BOM Management Logic ---

  async createBOMHeader(projectId: string, name: string): Promise<BOMHeader> {
    const header = this.bomHeaderRepository.create({
      projectId,
      name,
      status: BOMStatus.DRAFT,
    });
    return this.bomHeaderRepository.save(header);
  }

  async getBOM(headerId: string): Promise<BOMHeader> {
    const header = await this.bomHeaderRepository.findOne({
      where: { id: headerId },
      relations: ['details', 'details.item', 'details.subDetails'],
    });
    if (!header) throw new NotFoundException('BOM not found');
    return header;
  }

  /**
   * Adds an item to the BOM and, when the item is itself made from a BOM
   * (its default active production BOM), that BOM's lines under it, level by
   * level. An item that appears inside itself is listed but not opened again.
   */
  async explodePrototypeToBOM(
    headerId: string,
    itemId: string,
    quantity: number = 1,
    parentDetailId?: string,
    path: string[] = [],
  ): Promise<void> {
    const item = await this.itemRepository.findOne({ where: { id: itemId } });
    if (!item) {
      if (!path.length) throw new NotFoundException('Item not found');
      return;
    }

    const savedDetail = await this.bomDetailRepository.save(
      this.bomDetailRepository.create({
        headerId,
        itemId,
        quantity,
        uom: item.baseUOM,
        parentDetailId,
      }),
    );
    if (path.includes(itemId)) return;

    const recipe = await this.itemRepository.manager.getRepository(BOM).findOne({
      where: { itemId, isActive: true, status: ProductionBOMStatus.ACTIVE },
      relations: ['items'],
      order: { isDefault: 'DESC', version: 'DESC' },
    });
    const batch = Number(recipe?.quantity) || 1;
    for (const line of recipe?.items ?? []) {
      if (!line.itemId) continue;
      await this.explodePrototypeToBOM(
        headerId,
        line.itemId,
        (Number(line.quantity) / batch) * quantity,
        savedDetail.id,
        [...path, itemId],
      );
    }
  }

  /** Verify (lock) a draft BOM as the signed-in user; needs at least one line, all quantities above 0. */
  async verifyAndLockBOM(headerId: string): Promise<BOMHeader> {
    const header = await this.getBOM(headerId);
    if (header.status !== BOMStatus.DRAFT) {
      throw new BadRequestException(`BOM is ${header.status}; only a draft can be verified`);
    }
    if (!header.details?.length) throw new BadRequestException('BOM has no lines');
    for (const detail of header.details) {
      if (Number(detail.quantity) <= 0) {
        throw new BadRequestException(`Invalid quantity for item ${detail.itemId}`);
      }
    }

    const ctx = TenantContext.current();
    header.status = BOMStatus.VERIFIED;
    header.verifiedBy = (ctx?.username ?? ctx?.userId ?? null) as any;
    header.verifiedAt = new Date();

    return this.bomHeaderRepository.save(header);
  }

  async releaseBOM(headerId: string): Promise<BOMHeader> {
    const header = await this.getBOM(headerId);
    if (header.status !== BOMStatus.VERIFIED) {
      throw new BadRequestException('BOM must be verified before release');
    }
    header.status = BOMStatus.RELEASED;
    return this.bomHeaderRepository.save(header);
  }
}
