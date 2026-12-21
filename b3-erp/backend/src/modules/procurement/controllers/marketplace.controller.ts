import { Body, Controller, Get, Headers, Post, Query } from '@nestjs/common';
import { companyOr } from '../../../common/tenancy/tenant-context';
import { MarketplaceCheckoutDto } from '../dto/marketplace.dto';
import { MarketplaceService } from '../services/marketplace.service';

/** E-marketplace: supplier catalogue items and cart checkout to a requisition. */
@Controller('procurement/marketplace')
export class MarketplaceController {
  constructor(private readonly service: MarketplaceService) {}

  @Get('catalog')
  catalog(
    @Headers('x-company-id') companyId: string,
    @Query('search') search?: string,
    @Query('category') category?: string,
    @Query('supplierId') supplierId?: string,
  ) {
    return this.service.listCatalog(companyOr(companyId, 'default'), {
      search,
      category,
      supplierId,
    });
  }

  /** Creates a draft purchase requisition from the cart. */
  @Post('checkout')
  checkout(@Headers('x-company-id') companyId: string, @Body() body: MarketplaceCheckoutDto) {
    return this.service.checkout(companyOr(companyId, 'default'), body);
  }
}
