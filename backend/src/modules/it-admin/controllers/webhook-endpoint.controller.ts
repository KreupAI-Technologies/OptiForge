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
import {
  WebhookEndpointService,
  WebhookEndpointView,
  webhookEventTypes,
} from '../services/webhook-endpoint.service';
import { WebhookDeliveryService } from '../services/webhook-delivery.service';
import { WebhookEndpoint } from '../entities/webhook-endpoint.entity';
import { WebhookDelivery } from '../entities/webhook-delivery.entity';
import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';

@ApiTags('IT Admin - Webhook Endpoints')
@Controller('it-admin/webhook-endpoints')
export class WebhookEndpointController {
  constructor(
    private readonly service: WebhookEndpointService,
    private readonly deliveries: WebhookDeliveryService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List webhook endpoints (secrets shown only as a hint)' })
  @ApiQuery({ name: 'companyId', required: false })
  @ApiQuery({ name: 'status', required: false })
  async findAll(
    @Query('companyId') companyId?: string,
    @Query('status') status?: string,
  ): Promise<WebhookEndpointView[]> {
    return this.service.findAll({ companyId, status });
  }

  @Get('event-types')
  @ApiOperation({ summary: 'Events an endpoint can subscribe to' })
  eventTypes(): Array<{ value: string; group: string }> {
    return webhookEventTypes();
  }

  @Post('deliveries/:deliveryId/retry')
  @ApiOperation({ summary: 'Queue a failed delivery for another attempt' })
  retry(@Param('deliveryId') deliveryId: string): Promise<WebhookDelivery> {
    return this.deliveries.retry(deliveryId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get webhook endpoint by ID' })
  async findOne(@Param('id') id: string): Promise<WebhookEndpointView> {
    return this.service.findOne(id);
  }

  @Get(':id/deliveries')
  @ApiOperation({ summary: 'Recent deliveries to this endpoint' })
  listDeliveries(
    @Param('id') id: string,
    @Query('limit') limit?: string,
  ): Promise<WebhookDelivery[]> {
    return this.deliveries.list(id, Number(limit) || 50);
  }

  @Post(':id/test')
  @ApiOperation({ summary: 'Send a webhook.test event now' })
  test(@Param('id') id: string): Promise<WebhookDelivery> {
    return this.deliveries.test(id);
  }

  @Post(':id/rotate-secret')
  @ApiOperation({ summary: 'Generate a new signing secret (shown once)' })
  rotateSecret(@Param('id') id: string): Promise<WebhookEndpointView> {
    return this.service.rotateSecret(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create webhook endpoint (the signing secret is returned once)' })
  async create(
    @Body(new EntityBodyPipe(WebhookEndpoint)) data: Partial<WebhookEndpoint>,
  ): Promise<WebhookEndpointView> {
    return this.service.create(data);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update webhook endpoint' })
  async update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(WebhookEndpoint)) data: Partial<WebhookEndpoint>,
  ): Promise<WebhookEndpointView> {
    return this.service.update(id, data);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete webhook endpoint' })
  async remove(@Param('id') id: string): Promise<void> {
    return this.service.remove(id);
  }
}
