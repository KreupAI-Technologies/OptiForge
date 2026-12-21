import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { HandoverService } from '../services/handover.service';
import {
  AcceptHandoverDto,
  AddHandoverDocumentDto,
  CreateHandoverDto,
  ProvideHandoverDocumentDto,
  RejectHandoverDto,
  UpdateHandoverDto,
} from '../dto/handover.dto';

/** Sales-to-project handover of approved sales orders. */
@Controller('sales/handovers')
export class HandoverController {
  constructor(private readonly service: HandoverService) {}

  /** status: one or several, comma separated (Pending,Submitted,Accepted,Rejected). */
  @Get()
  findAll(@Query('status') status?: string) {
    return this.service.findAll({ status });
  }

  /** Approved orders without a handover yet. */
  @Get('eligible-orders')
  eligibleOrders() {
    return this.service.eligibleOrders();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  create(@Body() body: CreateHandoverDto) {
    return this.service.create(body);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() body: UpdateHandoverDto) {
    return this.service.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }

  @Get(':id/documents')
  documents(@Param('id') id: string) {
    return this.service.documents(id);
  }

  @Post(':id/documents')
  addDocument(@Param('id') id: string, @Body() body: AddHandoverDocumentDto) {
    return this.service.addDocument(id, body);
  }

  @Put(':id/documents/:docId')
  provideDocument(
    @Param('id') id: string,
    @Param('docId') docId: string,
    @Body() body: ProvideHandoverDocumentDto,
  ) {
    return this.service.provideDocument(id, docId, body);
  }

  @Delete(':id/documents/:docId')
  clearDocument(@Param('id') id: string, @Param('docId') docId: string) {
    return this.service.clearDocument(id, docId);
  }

  @Post(':id/submit')
  submit(@Param('id') id: string) {
    return this.service.submit(id);
  }

  @Post(':id/accept')
  accept(@Param('id') id: string, @Body() body: AcceptHandoverDto) {
    return this.service.accept(id, body);
  }

  /** Production work orders of an accepted handover; creates them if they are missing. */
  @Post(':id/work-orders')
  workOrders(@Param('id') id: string) {
    return this.service.workOrdersFor(id);
  }

  @Post(':id/reject')
  reject(@Param('id') id: string, @Body() body: RejectHandoverDto) {
    return this.service.reject(id, body.reason);
  }
}
