import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { SystemHealthService } from '../services/system-health.service';

@ApiTags('IT Admin - System Monitoring')
@Controller('it-admin/monitoring')
export class SystemMonitorController {
  constructor(private readonly health_: SystemHealthService) {}

  @Get('health')
  @ApiOperation({
    summary:
      'Live platform health: database, Redis, queues, outboxes, email, storage, instances (system admins)',
  })
  async health() {
    return this.health_.health();
  }

  @Get('instances')
  @ApiOperation({ summary: 'Backend instances and their latest telemetry (system admins)' })
  async instances() {
    return this.health_.listInstances();
  }

  @Get('performance')
  @ApiOperation({
    summary:
      'Telemetry time series across instances, plus busiest routes of this instance (system admins)',
  })
  @ApiQuery({ name: 'hours', required: false })
  async performance(@Query('hours') hours?: string) {
    return this.health_.performance(hours ? Number(hours) : 24);
  }
}
