import { Body, Controller, Delete, Get, Param, Post, Put } from '@nestjs/common';
import { CreateSalesTargetDto, UpdateSalesTargetDto } from '../dto/sales-target.dto';
import { SalesTargetService } from '../services/sales-target.service';

@Controller('sales/analytics/targets')
export class SalesTargetController {
  constructor(private readonly service: SalesTargetService) {}

  @Get()
  findAll() {
    return this.service.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  /** The booked orders counted towards the target. */
  @Get(':id/orders')
  contributions(@Param('id') id: string) {
    return this.service.contributions(id);
  }

  @Post()
  create(@Body() dto: CreateSalesTargetDto) {
    return this.service.create(dto);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() dto: UpdateSalesTargetDto) {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
