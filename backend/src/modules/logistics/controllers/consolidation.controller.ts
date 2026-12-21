import { Controller, Get, Post, Body, Param, ParseUUIDPipe, Req } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { ConsolidationService, ConsolidateRequest } from '../services/consolidation.service';

@ApiTags('Logistics - Consolidation')
@Controller('logistics/consolidation')
export class ConsolidationController {
  constructor(private readonly consolidationService: ConsolidationService) {}

  @Get('opportunities')
  @ApiOperation({ summary: 'Find consolidation opportunities among pending outbound shipments' })
  opportunities() {
    return this.consolidationService.findConsolidationOpportunities();
  }

  @Get('pending-orders')
  @ApiOperation({ summary: 'Pending outbound road shipments not yet on a trip' })
  pendingOrders() {
    return this.consolidationService.getPendingOrders();
  }

  @Get('report')
  @ApiOperation({ summary: 'Consolidated trips: counts, utilisation and measured savings' })
  report() {
    return this.consolidationService.getConsolidationReport();
  }

  @Post('consolidate')
  @ApiOperation({ summary: 'Put shipments on one trip with a chosen vehicle and driver' })
  consolidate(@Body() body: ConsolidateRequest & { orderIds?: string[] }, @Req() req: any) {
    return this.consolidationService.consolidateOrders(
      { ...body, shipmentIds: body.shipmentIds ?? body.orderIds ?? [] },
      req.user,
    );
  }

  @Post(':id/dispatch')
  @ApiOperation({ summary: 'Start a consolidated trip and dispatch its shipments' })
  dispatch(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.consolidationService.dispatchConsolidation(id, req.user);
  }
}
