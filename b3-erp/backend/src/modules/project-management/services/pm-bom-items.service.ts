import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PmBomItemEntity } from '../entities/pm-bom-item.entity';
import { companyOr, TenantContext } from '../../../common/tenancy/tenant-context';

@Injectable()
export class PmBomItemsService {
  constructor(
    @InjectRepository(PmBomItemEntity)
    private readonly repo: Repository<PmBomItemEntity>,
  ) {}

  async findAll(
    companyId = companyOr(undefined, 'default'),
    status?: string,
    projectId?: string,
  ): Promise<PmBomItemEntity[]> {
    const where: any = { companyId };
    if (status) where.status = status;
    if (projectId) where.projectId = projectId;
    return this.repo.find({ where, order: { createdAt: projectId ? 'ASC' : 'DESC' } });
  }

  private async assertUnlocked(projectId?: string | null): Promise<void> {
    if (!projectId) return;
    const locked = await this.repo.count({ where: { projectId, locked: true } });
    if (locked) throw new ConflictException('The BOM is locked. Unlock it before changing lines.');
  }

  async setLocked(
    projectId: string,
    locked: boolean,
  ): Promise<{ projectId: string; locked: boolean; lines: number }> {
    const rows = await this.repo.find({ where: { projectId } });
    if (locked && !rows.length) throw new BadRequestException('Add BOM lines before locking.');
    const c = TenantContext.current();
    for (const r of rows) {
      r.locked = locked;
      r.lockedBy = locked ? (c?.userId ?? c?.username ?? 'system') : null;
    }
    await this.repo.save(rows);
    return { projectId, locked, lines: rows.length };
  }

  async findOne(id: string): Promise<PmBomItemEntity> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`BOM item ${id} not found`);
    return row;
  }

  async create(data: Partial<PmBomItemEntity>): Promise<PmBomItemEntity> {
    // Resolve the effective project (a sub-component inherits its parent's)
    // before checking the lock, so a parentId-only line can't slip into a
    // locked BOM.
    if (data.parentId) {
      const parent = await this.findOne(data.parentId);
      if (parent.locked)
        throw new ConflictException('The BOM is locked. Unlock it before changing lines.');
      data.projectId = data.projectId ?? parent.projectId;
      data.level = (parent.level ?? 0) + 1;
    }
    await this.assertUnlocked(data.projectId);
    const row = this.repo.create({ companyId: companyOr(undefined, 'default'), ...data });
    return this.repo.save(row);
  }

  async update(id: string, data: Partial<PmBomItemEntity>): Promise<PmBomItemEntity> {
    const row = await this.findOne(id);
    if (row.locked)
      throw new ConflictException('The BOM is locked. Unlock it before changing lines.');
    const { id: _id, createdAt, updatedAt, ...rest } = data as any;
    Object.assign(row, rest);
    return this.repo.save(row);
  }

  async remove(id: string): Promise<void> {
    const row = await this.findOne(id);
    if (row.locked)
      throw new ConflictException('The BOM is locked. Unlock it before changing lines.');
    await this.repo.delete({ parentId: id });
    const result = await this.repo.delete(id);
    if (result.affected === 0) throw new NotFoundException(`BOM item ${id} not found`);
  }
}
