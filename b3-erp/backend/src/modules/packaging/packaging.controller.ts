import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, FindOptionsOrder, ObjectLiteral, Repository } from 'typeorm';
import { EntityBodyPipe } from '../../common/validation/entity-body.pipe';
import { nextSequentialNumber } from '../../common/numbering/next-sequential-number';
import {
  PackagingJob,
  PackagingMaterial,
  PackagingShippingBill,
  PackagingStaging,
} from './entities/packaging.entity';

/**
 * Packing floor: materials, jobs, staging and shipping bills. Reads and
 * writes go through TypeORM repositories, so they are limited to the caller's
 * company (tenant query filter + subscriber); this used to be raw SQL over
 * tables without a company column.
 */
@ApiTags('Packaging')
@Controller('packaging')
export class PackagingController {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(PackagingMaterial)
    private readonly materials: Repository<PackagingMaterial>,
    @InjectRepository(PackagingJob)
    private readonly jobs: Repository<PackagingJob>,
    @InjectRepository(PackagingStaging)
    private readonly staging: Repository<PackagingStaging>,
    @InjectRepository(PackagingShippingBill)
    private readonly bills: Repository<PackagingShippingBill>,
  ) {}

  private list<T extends ObjectLiteral & { projectId: string | null }>(
    repo: Repository<T>,
    projectId: string | undefined,
    order: FindOptionsOrder<T>,
  ): Promise<T[]> {
    return repo.find({ where: projectId ? ({ projectId } as any) : {}, order });
  }

  private async update<T extends ObjectLiteral & { id: string }>(
    repo: Repository<T>,
    id: string,
    data: Partial<T>,
    what: string,
  ): Promise<T> {
    const row = await repo.findOne({ where: { id } as any });
    if (!row) {
      throw new NotFoundException(`${what} not found`);
    }
    return repo.save(repo.merge(row, data as any));
  }

  // Packing materials
  @Get('materials')
  @ApiOperation({ summary: 'List packing materials for a project' })
  listMaterials(@Query('projectId') projectId?: string): Promise<PackagingMaterial[]> {
    return this.list(this.materials, projectId, { name: 'ASC' });
  }

  @Post('materials')
  @ApiOperation({ summary: 'Create a packing material' })
  createMaterial(
    @Body(new EntityBodyPipe(PackagingMaterial)) data: Partial<PackagingMaterial>,
  ): Promise<PackagingMaterial> {
    return this.materials.save(this.materials.create(data));
  }

  @Put('materials/:id')
  updateMaterial(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new EntityBodyPipe(PackagingMaterial)) data: Partial<PackagingMaterial>,
  ): Promise<PackagingMaterial> {
    return this.update(this.materials, id, data, 'Packing material');
  }

  @Delete('materials/:id')
  async deleteMaterial(@Param('id', ParseUUIDPipe) id: string): Promise<{ success: boolean }> {
    const row = await this.materials.findOne({ where: { id } });
    if (!row) {
      throw new NotFoundException('Packing material not found');
    }
    await this.materials.remove(row);
    return { success: true };
  }

  // Packing jobs (operations)
  @Get('jobs')
  @ApiOperation({ summary: 'List packing jobs for a project' })
  listJobs(@Query('projectId') projectId?: string): Promise<PackagingJob[]> {
    return this.list(this.jobs, projectId, { createdAt: 'DESC' });
  }

  @Post('jobs')
  createJob(
    @Body(new EntityBodyPipe(PackagingJob)) data: Partial<PackagingJob>,
  ): Promise<PackagingJob> {
    return this.jobs.save(this.jobs.create(data));
  }

  @Put('jobs/:id')
  updateJob(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new EntityBodyPipe(PackagingJob)) data: Partial<PackagingJob>,
  ): Promise<PackagingJob> {
    return this.update(this.jobs, id, data, 'Packing job');
  }

  // Staging items
  @Get('staging')
  @ApiOperation({ summary: 'List staged items for a project' })
  listStaging(@Query('projectId') projectId?: string): Promise<PackagingStaging[]> {
    return this.list(this.staging, projectId, { stagedDate: 'DESC', createdAt: 'DESC' });
  }

  @Post('staging')
  createStaging(
    @Body(new EntityBodyPipe(PackagingStaging)) data: Partial<PackagingStaging>,
  ): Promise<PackagingStaging> {
    return this.staging.save(this.staging.create(data));
  }

  @Put('staging/:id')
  updateStaging(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new EntityBodyPipe(PackagingStaging)) data: Partial<PackagingStaging>,
  ): Promise<PackagingStaging> {
    return this.update(this.staging, id, data, 'Staged item');
  }

  // Shipping bills
  @Get('shipping-bills')
  @ApiOperation({ summary: 'List shipping bills for a project' })
  listBills(@Query('projectId') projectId?: string): Promise<PackagingShippingBill[]> {
    return this.list(this.bills, projectId, { createdAt: 'DESC' });
  }

  @Post('shipping-bills')
  createBill(
    @Body(new EntityBodyPipe(PackagingShippingBill)) data: Partial<PackagingShippingBill>,
  ): Promise<PackagingShippingBill> {
    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(PackagingShippingBill);
      // The bill number is required; number it when the client leaves it out.
      const billNumber =
        data.billNumber ||
        (await nextSequentialNumber(manager, PackagingShippingBill, 'billNumber', {
          prefix: `SB-${new Date().getFullYear()}-`,
          width: 5,
        }));
      return repo.save(repo.create({ ...data, billNumber }));
    });
  }

  @Put('shipping-bills/:id')
  updateBill(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new EntityBodyPipe(PackagingShippingBill)) data: Partial<PackagingShippingBill>,
  ): Promise<PackagingShippingBill> {
    return this.update(this.bills, id, data, 'Shipping bill');
  }
}
