import { Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { StockMovementOutboxService } from './stock-movement-outbox.service';

/** Stock movements queued by other modules (goods receipts), and retrying failed ones (GAP-14). */
@ApiTags('Inventory - Stock Movements Queue')
@Controller('inventory/stock-movement-outbox')
export class StockMovementOutboxController {
  constructor(private readonly service: StockMovementOutboxService) {}

  @Get()
  @ApiOperation({ summary: 'List queued stock movements (PENDING, POSTED or FAILED)' })
  @ApiQuery({ name: 'status', required: false })
  list(@Query('status') status?: string) {
    return this.service.list(status);
  }

  @Post(':id/retry')
  @ApiOperation({ summary: 'Queue a failed stock movement again' })
  retry(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.retry(id);
  }
}
