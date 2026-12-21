import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DieToolAsset } from '../entities/die-tool-asset.entity';

@Injectable()
export class DieToolAssetService {
  constructor(
    @InjectRepository(DieToolAsset)
    private readonly repo: Repository<DieToolAsset>,
  ) {}

  async create(createDto: Partial<DieToolAsset>): Promise<DieToolAsset> {
    if (createDto.assetCode) {
      const existing = await this.repo.findOne({ where: { assetCode: createDto.assetCode } });
      if (existing) {
        throw new BadRequestException(`Asset ${createDto.assetCode} already exists`);
      }
    }
    const entity = this.repo.create(createDto);
    return this.repo.save(entity);
  }

  async findAll(filters?: { status?: string; type?: string }): Promise<DieToolAsset[]> {
    const query = this.repo.createQueryBuilder('a');
    if (filters?.status) {
      query.andWhere('a.status = :status', { status: filters.status });
    }
    if (filters?.type) {
      query.andWhere('a.type = :type', { type: filters.type });
    }
    query.orderBy('a.assetCode', 'ASC');
    return query.getMany();
  }

  async findOne(id: string): Promise<DieToolAsset> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity) {
      throw new NotFoundException(`Asset with ID ${id} not found`);
    }
    return entity;
  }

  async update(id: string, updateDto: Partial<DieToolAsset>): Promise<DieToolAsset> {
    const entity = await this.findOne(id);
    Object.assign(entity, updateDto);
    return this.repo.save(entity);
  }

  /** Issue an available die/tool to a work order or location. */
  async issue(id: string, body: { workOrder?: string; location?: string }): Promise<DieToolAsset> {
    const entity = await this.findOne(id);
    if (entity.status !== 'Available') {
      throw new BadRequestException(
        `${entity.assetCode} is not available (status: ${entity.status})`,
      );
    }
    if (!body?.workOrder && !body?.location) {
      throw new BadRequestException('A work order or location is required to issue a tool');
    }
    entity.status = 'Issued';
    entity.currentWorkOrder = body.workOrder ?? null;
    if (body.location) entity.location = body.location;
    return this.repo.save(entity);
  }

  /**
   * Return an issued die/tool, adding the cycles it ran. A tool at or past its
   * maximum life is retired; a damaged one goes to maintenance.
   */
  async returnTool(
    id: string,
    body: { cyclesUsed?: number; location?: string; condition?: string },
  ): Promise<DieToolAsset> {
    const entity = await this.findOne(id);
    if (entity.status !== 'Issued') {
      throw new BadRequestException(`${entity.assetCode} is not issued (status: ${entity.status})`);
    }
    const cycles = Number(body?.cyclesUsed ?? 0);
    if (!Number.isFinite(cycles) || cycles < 0) {
      throw new BadRequestException('cyclesUsed must be zero or more');
    }
    entity.lifeUsed = Number(entity.lifeUsed ?? 0) + Math.round(cycles);
    entity.currentWorkOrder = null;
    if (body?.location) entity.location = body.location;
    if (entity.maxLife > 0 && entity.lifeUsed >= entity.maxLife) entity.status = 'Retired';
    else if (body?.condition && body.condition.toLowerCase() !== 'good')
      entity.status = 'Maintenance';
    else entity.status = 'Available';
    return this.repo.save(entity);
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    await this.repo.remove(entity);
  }
}
