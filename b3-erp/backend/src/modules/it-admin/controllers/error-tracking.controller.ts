import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ErrorTrackingService } from '../services/error-tracking.service';

@ApiTags('IT Admin - Error Tracking')
@Controller('it-admin/errors')
export class ErrorTrackingController {
  constructor(private readonly service: ErrorTrackingService) {}

  @Get()
  @ApiOperation({ summary: 'Server errors grouped into issues, most recent first (system admins)' })
  @ApiQuery({ name: 'status', required: false, enum: ['open', 'resolved', 'ignored', 'all'] })
  @ApiQuery({ name: 'source', required: false, enum: ['http', 'job', 'all'] })
  @ApiQuery({ name: 'q', required: false })
  @ApiQuery({ name: 'days', required: false })
  async list(
    @Query('status') status?: string,
    @Query('source') source?: string,
    @Query('q') q?: string,
    @Query('days') days?: string,
  ) {
    return this.service.list({ status, source, q, days: days ? Number(days) : undefined });
  }

  @Get('stats')
  @ApiOperation({ summary: 'Open, regressed, new in 24 h, occurrences in 24 h' })
  async stats() {
    return this.service.stats();
  }

  @Get(':id')
  @ApiOperation({ summary: 'One issue with its stack and the latest 50 occurrences' })
  async get(@Param('id') id: string) {
    return this.service.get(id);
  }

  @Post(':id/status')
  @ApiOperation({ summary: 'Mark an issue resolved, ignored or open again' })
  async setStatus(
    @Param('id') id: string,
    @Body() body: { status?: string; note?: string },
    @Req() req: any,
  ) {
    return this.service.setStatus(id, body, req.user ?? {});
  }
}
