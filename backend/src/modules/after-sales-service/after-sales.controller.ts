import { Controller, Get, Post, Put, Query, Body, Req, Param, ParseUUIDPipe } from '@nestjs/common';
import { AfterSalesService } from './services/after-sales.service';
import { SparePartStockService } from './services/spare-part-stock.service';
import { LinkSparePartItemDto } from './dto/parts-requisition.dto';

@Controller('after-sales')
export class AfterSalesController {
  constructor(
    private readonly afterSalesService: AfterSalesService,
    private readonly partStock: SparePartStockService,
  ) {}

  /** The catalog, with each linked part's on-hand quantity from the inventory balances. */
  @Get('spare-parts')
  async getSpareParts(@Query('category') category?: string, @Query('search') search?: string) {
    return this.partStock.withStock(
      await this.afterSalesService.findAllParts({ category, search }),
    );
  }

  /** Links a spare part to the inventory item it is stocked and issued as (or unlinks it). */
  @Put('spare-parts/:id/item')
  linkItem(@Param('id', ParseUUIDPipe) id: string, @Body() body: LinkSparePartItemDto) {
    return this.partStock.link(id, body);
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
