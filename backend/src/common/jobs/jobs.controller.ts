import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  DefaultValuePipe,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { JobsService } from './jobs.service';

/** Background job queues, for system administrators (GAP-13). */
@ApiTags('Admin - Background Jobs')
@Controller('admin/jobs')
export class JobsController {
  constructor(private readonly jobs: JobsService) {}

  @Get()
  @ApiOperation({ summary: 'Each queue: Redis state, job counts, jobs waiting for Redis' })
  summary() {
    return this.jobs.summary();
  }

  @Get(':queue/failed')
  @ApiOperation({ summary: 'Jobs that failed after all attempts, newest first' })
  failed(
    @Param('queue') queue: string,
    @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit: number,
  ) {
    return this.jobs.failed(queue, limit);
  }

  @Post(':queue/:jobId/retry')
  @ApiOperation({ summary: 'Run a failed job again' })
  retry(@Param('queue') queue: string, @Param('jobId') jobId: string) {
    return this.jobs.retry(queue, jobId);
  }
}
