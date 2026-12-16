import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CrossDockOperation } from '../entities/warehouse-yard.entity';

/** Cross-dock operations of the caller's company (tenant-filtered TypeORM repository). */
@ApiTags('Logistics - Cross-Dock Operations')
@Controller('logistics/cross-dock-operations')
export class CrossDockOperationController {
  constructor(
    @InjectRepository(CrossDockOperation)
    private readonly operations: Repository<CrossDockOperation>,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Get all cross-dock operations' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'priority', required: false })
  findAll(
    @Query('status') status?: string,
    @Query('priority') priority?: string,
  ): Promise<CrossDockOperation[]> {
    return this.operations.find({
      where: { ...(status ? { status } : {}), ...(priority ? { priority } : {}) },
      order: { createdAt: 'DESC' },
    });
  }
}
