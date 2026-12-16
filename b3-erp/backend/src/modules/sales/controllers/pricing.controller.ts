import { Body, Controller, Post } from '@nestjs/common';
import { PriceLinesDto } from '../dto/pricing.dto';
import { PricingService } from '../services/pricing.service';

/** Prices quotation and order lines from the price list, special prices, discounts and promotions. */
@Controller('sales/pricing')
export class PricingController {
  constructor(private readonly pricing: PricingService) {}

  @Post('price-lines')
  priceLines(@Body() dto: PriceLinesDto) {
    return this.pricing.priceLines(dto.customerId ?? '', dto.lines, dto.date ? new Date(dto.date) : new Date());
  }
}
