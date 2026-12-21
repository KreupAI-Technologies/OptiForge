import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import {
  AcknowledgeDeliveryNoteDto,
  CreateDeliveryNoteDto,
  DisputeDeliveryNoteDto,
} from '../dto/delivery-note.dto';
import { DeliveryNoteService } from '../services/delivery-note.service';

/** Delivery notes (goods issue) against sales orders. */
@Controller('sales/delivery-notes')
export class DeliveryNoteController {
  constructor(private readonly service: DeliveryNoteService) {}

  /** status: one or several, comma separated (draft,issued,acknowledged,disputed,cancelled). */
  @Get()
  findAll(
    @Query('status') status?: string,
    @Query('orderId') orderId?: string,
    @Query('search') search?: string,
  ) {
    return this.service.findAll({ status, orderId, search });
  }

  /** Orders with goods still to deliver. */
  @Get('orders')
  deliverableOrders() {
    return this.service.deliverableOrders();
  }

  /** An order's lines with what is left to deliver. */
  @Get('orders/:orderId')
  deliverable(@Param('orderId') orderId: string) {
    return this.service.deliverable(orderId);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  create(@Body() body: CreateDeliveryNoteDto) {
    return this.service.create(body);
  }

  @Post(':id/issue')
  issue(@Param('id') id: string) {
    return this.service.issue(id);
  }

  @Post(':id/acknowledge')
  acknowledge(@Param('id') id: string, @Body() body: AcknowledgeDeliveryNoteDto) {
    return this.service.acknowledge(id, body);
  }

  @Post(':id/dispute')
  dispute(@Param('id') id: string, @Body() body: DisputeDeliveryNoteDto) {
    return this.service.dispute(id, body.reason);
  }

  @Post(':id/cancel')
  cancel(@Param('id') id: string) {
    return this.service.cancel(id);
  }
}
