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
import { PriceListItemService } from '../services/price-list-item.service';
import { PriceListItem } from '../entities/price-list-item.entity';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
@Controller('sales/pricing/lists')
export class PriceListItemController {
  constructor(private readonly service: PriceListItemService) {}

  @Get()
  findAll(@Query('companyId') companyId?: string) {
    return this.service.findAll(companyId);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  create(@Body(new EntityBodyPipe(PriceListItem)) data: Partial<PriceListItem>) {
    return this.service.create(data);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body(new EntityBodyPipe(PriceListItem)) data: Partial<PriceListItem>) {
    return this.service.update(id, data);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
