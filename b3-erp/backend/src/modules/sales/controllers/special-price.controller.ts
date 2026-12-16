import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
} from '@nestjs/common';
import { SpecialPriceService } from '../services/special-price.service';
import { SpecialPrice } from '../entities/special-price.entity';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
@Controller('sales/pricing/special')
export class SpecialPriceController {
  constructor(private readonly service: SpecialPriceService) {}

  @Get()
  findAll(@Query('companyId') companyId?: string) {
    return this.service.findAll(companyId);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  create(@Body(new EntityBodyPipe(SpecialPrice)) data: Partial<SpecialPrice>) {
    return this.service.create(data);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body(new EntityBodyPipe(SpecialPrice)) data: Partial<SpecialPrice>) {
    return this.service.update(id, data);
  }

  /** Approves a pending special price; pricing applies it from then on. */
  @Post(':id/approve')
  approve(@Param('id') id: string) {
    return this.service.approve(id);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
