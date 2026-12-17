import { Controller, Get, Post, Query, Body, Req } from '@nestjs/common';
import { AfterSalesService } from './services/after-sales.service';

@Controller('after-sales')
export class AfterSalesController {
  constructor(private readonly afterSalesService: AfterSalesService) {}

  @Get('spare-parts')
  async getSpareParts(@Query('category') category?: string, @Query('search') search?: string) {
    return this.afterSalesService.findAllParts({ category, search });
  }

  @Post('order-part')
  async orderPart(
    @Body()
    body: {
      partId: string;
      quantity: number;
      customerId: string;
      customerName?: string;
      serviceRequestId?: string;
    },
    @Req() req: any,
  ) {
    return this.afterSalesService.orderSparePart(
      body ?? ({} as any),
      req.user?.username ?? req.user?.id,
    );
  }
}
