import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import {
  CompleteSalesReturnDto,
  CreateSalesReturnDto,
  InspectSalesReturnDto,
  ReceiveSalesReturnDto,
  RejectSalesReturnDto,
} from '../dto/sales-return.dto';
import { SalesReturnService } from '../services/sales-return.service';

/** Sales returns (RMA): request, approve, receive, inspect, then credit or replace. */
@Controller('sales/returns')
export class SalesReturnController {
  constructor(private readonly returns: SalesReturnService) {}

  @Get()
  findAll(
    @Query('status') status?: string,
    @Query('resolution') resolution?: string,
    @Query('search') search?: string,
  ) {
    return this.returns.findAll({ status, resolution, search });
  }

  @Get('returnable/:orderId')
  returnable(@Param('orderId') orderId: string) {
    return this.returns.returnable(orderId);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.returns.findOne(id);
  }

  @Post()
  create(@Body() body: CreateSalesReturnDto) {
    return this.returns.create(body);
  }

  @Post(':id/approve')
  approve(@Param('id') id: string) {
    return this.returns.approve(id);
  }

  @Post(':id/reject')
  reject(@Param('id') id: string, @Body() body: RejectSalesReturnDto) {
    return this.returns.reject(id, body.reason);
  }

  @Post(':id/receive')
  receive(@Param('id') id: string, @Body() body: ReceiveSalesReturnDto) {
    return this.returns.receive(id, body);
  }

  @Post(':id/inspect')
  inspect(@Param('id') id: string, @Body() body: InspectSalesReturnDto) {
    return this.returns.inspect(id, body);
  }

  @Post(':id/complete')
  complete(@Param('id') id: string, @Body() body: CompleteSalesReturnDto) {
    return this.returns.complete(id, body ?? {});
  }
}
