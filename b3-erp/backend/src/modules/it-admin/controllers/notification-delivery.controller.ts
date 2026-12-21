import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { NotificationDeliveryService } from '../services/notification-delivery.service';

@ApiTags('IT Admin - Notifications')
@Controller('it-admin/notification-delivery')
export class NotificationDeliveryController {
  constructor(private readonly service: NotificationDeliveryService) {}

  @Get()
  @ApiOperation({
    summary:
      "Notifications this company's users received (by type, priority, read), delivery channels and routing rules",
  })
  @ApiQuery({ name: 'days', required: false })
  overview(@Query('days') days?: string) {
    return this.service.overview(days ? Number(days) : 30);
  }
}
