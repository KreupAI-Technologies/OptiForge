import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { SystemMonitorService } from '../services/system-monitor.service';
import { SystemHealthService } from '../services/system-health.service';
import { SystemMonitor } from '../entities/system-monitor.entity';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
@ApiTags('IT Admin - System Monitoring')
@Controller('it-admin/monitoring')
export class SystemMonitorController {
  constructor(
    private readonly service: SystemMonitorService,
    private readonly health_: SystemHealthService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List monitoring records' })
  @ApiQuery({ name: 'companyId', required: false })
  @ApiQuery({ name: 'kind', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'severity', required: false })
  @ApiQuery({ name: 'category', required: false })
  async findAll(
    @Query('companyId') companyId?: string,
    @Query('kind') kind?: string,
    @Query('status') status?: string,
    @Query('severity') severity?: string,
    @Query('category') category?: string,
  ): Promise<SystemMonitor[]> {
    return this.service.findAll({ companyId, kind, status, severity, category });
  }

  @Get('health')
  @ApiOperation({ summary: 'Live platform health: database, Redis, queues, outboxes, email, storage, instances (system admins)' })
  async health() {
    return this.health_.health();
  }

  @Get('instances')
  @ApiOperation({ summary: 'Backend instances and their latest telemetry (system admins)' })
  async instances() {
    return this.health_.listInstances();
  }

  @Get('performance')
  @ApiOperation({ summary: 'Telemetry time series across instances, plus busiest routes of this instance (system admins)' })
  @ApiQuery({ name: 'hours', required: false })
  async performance(@Query('hours') hours?: string) {
    return this.health_.performance(hours ? Number(hours) : 24);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get monitoring record by ID' })
  async findOne(@Param('id') id: string): Promise<SystemMonitor> {
    return this.service.findOne(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create monitoring record' })
  async create(@Body(new EntityBodyPipe(SystemMonitor)) data: Partial<SystemMonitor>): Promise<SystemMonitor> {
    return this.service.create(data);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update monitoring record' })
  async update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(SystemMonitor)) data: Partial<SystemMonitor>,
  ): Promise<SystemMonitor> {
    return this.service.update(id, data);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete monitoring record' })
  async remove(@Param('id') id: string): Promise<void> {
    return this.service.remove(id);
  }
}
