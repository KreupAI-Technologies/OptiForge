import { Body, Controller, Delete, Get, Param, Post, Put } from '@nestjs/common';
import { CreatePaymentTermsDto, UpdatePaymentTermsDto } from '../dto/payment-terms.dto';
import { PaymentTermsService } from '../services/payment-terms.service';

@Controller('sales/settings/payment-terms')
export class PaymentTermsController {
  constructor(private readonly service: PaymentTermsService) {}

  @Get()
  findAll() {
    return this.service.findAll();
  }

  @Post()
  create(@Body() dto: CreatePaymentTermsDto) {
    return this.service.create(dto);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() dto: UpdatePaymentTermsDto) {
    return this.service.update(id, dto);
  }

  @Post(':id/default')
  setDefault(@Param('id') id: string) {
    return this.service.setDefault(id);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
