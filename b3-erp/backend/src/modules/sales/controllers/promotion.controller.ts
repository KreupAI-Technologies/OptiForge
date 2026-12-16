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
import { PromotionService } from '../services/promotion.service';
import { Promotion } from '../entities/promotion.entity';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
@Controller('sales/pricing/promotions')
export class PromotionController {
  constructor(private readonly service: PromotionService) {}

  @Get()
  findAll(@Query('companyId') companyId?: string) {
    return this.service.findAll(companyId);
  }

  /** Booked sales of the promoted products during the promotion. */
  @Get(':id/performance')
  performance(@Param('id') id: string) {
    return this.service.performance(id);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  create(@Body(new EntityBodyPipe(Promotion)) data: Partial<Promotion>) {
    return this.service.create(data);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body(new EntityBodyPipe(Promotion)) data: Partial<Promotion>) {
    return this.service.update(id, data);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
