import { Controller, Get, Post, Query, Param, Body, Req } from '@nestjs/common';
import { KnowledgeCategory } from './entities/knowledge-base.entity';
import { AfterSalesService } from './services/after-sales.service';

@Controller('after-sales')
export class AfterSalesController {
  constructor(private readonly afterSalesService: AfterSalesService) {}

  @Get('knowledge')
  async getKnowledge(
    @Query('category') category?: KnowledgeCategory,
    @Query('search') search?: string,
  ) {
    return this.afterSalesService.findAllKnowledge({ category, search });
  }

  @Get('knowledge/:id')
  async getKnowledgeById(@Param('id') id: string) {
    return this.afterSalesService.findKnowledgeById(id);
  }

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
