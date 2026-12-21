import { Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { LedgerOutboxService } from './ledger-outbox.service';

/** Ledger postings queued by other modules, and retrying the ones that failed (GAP-14). */
@ApiTags('Finance - Ledger Postings Queue')
@Controller('finance/ledger-outbox')
export class LedgerOutboxController {
  constructor(private readonly service: LedgerOutboxService) {}

  @Get()
  @ApiOperation({ summary: 'List queued ledger postings (PENDING, POSTED or FAILED)' })
  @ApiQuery({ name: 'status', required: false })
  list(@Query('status') status?: string) {
    return this.service.list(status);
  }

  @Post(':id/retry')
  @ApiOperation({ summary: 'Queue a failed ledger posting again' })
  retry(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.retry(id);
  }
}
