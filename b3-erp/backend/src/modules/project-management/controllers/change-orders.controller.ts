import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ChangeOrdersService } from '../services/change-orders.service';
import {
  ChangeOrderBulkDto,
  ChangeOrderDecisionDto,
  ChangeOrderImplementationDto,
  ChangeOrderNotifyDto,
  CreateChangeOrderDto,
  UpdateChangeOrderDto,
} from '../dto/change-order.dto';

/** Project change orders: draft -> submitted -> approved / rejected -> implemented. */
@Controller('project-management/change-orders')
export class ChangeOrdersController {
  constructor(private readonly service: ChangeOrdersService) {}

  /** status: one or several, comma separated. */
  @Get()
  findAll(@Query('status') status?: string, @Query('projectId') projectId?: string) {
    return this.service.findAll({ status, projectId });
  }

  @Post('bulk')
  bulk(@Body() body: ChangeOrderBulkDto) {
    return this.service.bulk(body);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  create(@Body() body: CreateChangeOrderDto) {
    return this.service.create(body);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() body: UpdateChangeOrderDto) {
    return this.service.update(id, body);
  }

  @Post(':id/submit')
  submit(@Param('id') id: string) {
    return this.service.submit(id);
  }

  @Post(':id/approve')
  approve(@Param('id') id: string, @Body() body: ChangeOrderDecisionDto) {
    return this.service.approve(id, body?.remarks);
  }

  @Post(':id/reject')
  reject(@Param('id') id: string, @Body() body: ChangeOrderDecisionDto) {
    return this.service.reject(id, body?.remarks);
  }

  @Post(':id/implementation')
  implementation(@Param('id') id: string, @Body() body: ChangeOrderImplementationDto) {
    return this.service.implementation(id, body);
  }

  @Post(':id/notify')
  notify(@Param('id') id: string, @Body() body: ChangeOrderNotifyDto) {
    return this.service.notify(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
