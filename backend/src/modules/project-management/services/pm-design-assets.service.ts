import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { advisoryTransactionLock } from '../../../common/numbering';
import { PmDesignAssetEntity } from '../entities/pm-design-asset.entity';
import { companyOr } from '../../../common/tenancy/tenant-context';

@Injectable()
export class PmDesignAssetsService {
  constructor(
    @InjectRepository(PmDesignAssetEntity)
    private readonly repo: Repository<PmDesignAssetEntity>,
  ) {}

  async findAll(
    companyId = companyOr(undefined, 'default'),
    status?: string,
    projectId?: string,
  ): Promise<PmDesignAssetEntity[]> {
    const where: any = { companyId };
    if (status) where.status = status;
    if (projectId) where.projectId = projectId;
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<PmDesignAssetEntity> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Design asset ${id} not found`);
    return row;
  }

  /**
   * Add an asset. Uploading a file with the same name to the same project is a
   * new revision: it gets the next version number, starts pending review and
   * becomes the latest; earlier revisions stay for the history.
   */
  async create(data: Partial<PmDesignAssetEntity>): Promise<PmDesignAssetEntity> {
    const companyId = companyOr(undefined, 'default');
    const build = (version: number) =>
      ({
        companyId,
        status: 'pending',
        uploadDate: new Date().toISOString(),
        ...data,
        version,
        isLatest: true,
      }) as Partial<PmDesignAssetEntity>;
    if (!data.projectId || !data.fileName) return this.repo.save(this.repo.create(build(1)));
    // One transaction, serialized per (company, project, file name): two
    // concurrent uploads can't both take the same next version, and a failed
    // insert doesn't leave every earlier revision hidden.
    return this.repo.manager.transaction(async (m) => {
      await advisoryTransactionLock(
        m,
        `pm_design_assets:${companyId}:${data.projectId}:${data.fileName}`,
      );
      const repo = m.getRepository(PmDesignAssetEntity);
      const previous = await repo.find({
        where: { companyId, projectId: data.projectId, fileName: data.fileName },
      });
      let version = 1;
      if (previous.length) {
        version = Math.max(...previous.map((p) => p.version ?? 1)) + 1;
        await repo.update(
          previous.map((p) => p.id),
          { isLatest: false },
        );
      }
      return repo.save(repo.create(build(version)));
    });
  }

  async update(id: string, data: Partial<PmDesignAssetEntity>): Promise<PmDesignAssetEntity> {
    const row = await this.findOne(id);
    const { id: _id, createdAt, updatedAt, ...rest } = data as any;
    Object.assign(row, rest);
    return this.repo.save(row);
  }

  async remove(id: string): Promise<void> {
    const result = await this.repo.delete(id);
    if (result.affected === 0) throw new NotFoundException(`Design asset ${id} not found`);
  }
}
