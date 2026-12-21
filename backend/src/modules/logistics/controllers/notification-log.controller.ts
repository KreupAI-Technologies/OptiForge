import {
  BadRequestException,
  Controller,
  Get,
  ParseUUIDPipe,
  Post,
  Body,
  Query,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { NotificationLogService, NotifyRequest } from '../services/notification-log.service';
import { NotificationLog } from '../entities/notification-log.entity';

@ApiTags('Logistics - Notifications')
@Controller('logistics/notifications')
export class NotificationLogController {
  constructor(private readonly service: NotificationLogService) {}

  @Post('notify')
  @ApiOperation({
    summary:
      'Email a logistics notification (site / transporter) and log the outcome per recipient.',
  })
  async notify(@Body() body: NotifyRequest): Promise<NotificationLog> {
    return this.service.notify(body);
  }

  @Get('recipients')
  @ApiOperation({
    summary:
      "Who can be told about a project's delivery (carriers, drivers, installers, site contact)",
  })
  @ApiQuery({ name: 'projectId', required: true })
  @ApiQuery({ name: 'audience', required: true, enum: ['transporter', 'site'] })
  @ApiQuery({ name: 'woNumber', required: false })
  async recipients(
    @Query('projectId', new ParseUUIDPipe()) projectId: string,
    @Query('audience') audience: string,
    @Query('woNumber') woNumber?: string,
  ) {
    if (audience !== 'transporter' && audience !== 'site') {
      throw new BadRequestException('audience must be transporter or site');
    }
    return this.service.recipients(projectId, audience, woNumber);
  }

  @Get()
  @ApiOperation({ summary: 'List recorded logistics notifications' })
  @ApiQuery({ name: 'audience', required: false })
  @ApiQuery({ name: 'projectId', required: false })
  @ApiQuery({ name: 'coordinationId', required: false })
  async findAll(
    @Query('audience') audience?: string,
    @Query('projectId') projectId?: string,
    @Query('coordinationId') coordinationId?: string,
  ): Promise<NotificationLog[]> {
    return this.service.findAll({ audience, projectId, coordinationId });
  }
}
