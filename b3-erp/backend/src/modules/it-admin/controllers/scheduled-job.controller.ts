import { Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { SystemJobsService } from '../services/system-jobs.service';

/**
 * The system's scheduled jobs (the @Cron jobs that really run), their
 * schedule, next firing and run history. The old user-defined job records
 * had no runner ("Run now" only stamped a success), so they are gone.
 */
@ApiTags('IT Admin - Scheduled Jobs')
@Controller('it-admin/scheduled-jobs')
export class ScheduledJobController {
  constructor(private readonly jobs: SystemJobsService) {}

  @Get()
  @ApiOperation({ summary: 'Scheduled jobs with schedule, next run and last run' })
  list() {
    return this.jobs.list();
  }

  @Get('runs')
  @ApiOperation({ summary: 'Run history (last 30 days kept)' })
  @ApiQuery({ name: 'jobName', required: false })
  @ApiQuery({ name: 'limit', required: false })
  history(@Query('jobName') jobName?: string, @Query('limit') limit?: string) {
    return this.jobs.history(jobName || undefined, Number(limit) || 100);
  }

  @Post(':jobName/run')
  @ApiOperation({ summary: 'Run a job now (system administrators only)' })
  run(@Param('jobName') jobName: string) {
    return this.jobs.runNow(jobName);
  }
}
