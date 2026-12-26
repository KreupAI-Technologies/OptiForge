import { Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BooksService, PartySide } from './books.service';
import { TallyCheckService } from './tally-check.service';

/** Books read from the posted ledger. Dates are YYYY-MM-DD; without them, the financial year to date. */
@ApiTags('Finance - Books')
@Controller('finance/books')
export class BooksController {
  constructor(
    private readonly books: BooksService,
    private readonly tally: TallyCheckService,
  ) {}

  @Get('day-book')
  @ApiOperation({ summary: 'Every voucher in the books between two dates' })
  dayBook(
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('voucherType') voucherType?: string,
  ) {
    return this.books.dayBook({ startDate, endDate, voucherType });
  }

  @Get('waiting')
  @ApiOperation({
    summary: 'Vouchers outside the books: to approve, optional, memorandum, post-dated',
  })
  waiting() {
    return this.books.waiting();
  }

  @Get('group-summary')
  @ApiOperation({ summary: 'One level of the chart of accounts with totals' })
  groupSummary(
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('accountId') accountId?: string,
    @Query('scope') scope?: string,
  ) {
    return this.books.groupSummary({ startDate, endDate, accountId, scope });
  }

  @Get('ledger/:accountId')
  @ApiOperation({ summary: 'A ledger by month and by voucher' })
  ledger(
    @Param('accountId') accountId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.books.ledger(accountId, { startDate, endDate });
  }

  @Get('outstandings')
  @ApiOperation({ summary: 'Bills not yet settled, by party, with what is on account' })
  outstandings(@Query('side') side: PartySide = 'Customer') {
    return this.books.outstandings(side);
  }

  @Get('exceptions')
  @ApiOperation({ summary: 'Negative cash and balances on the wrong side' })
  exceptions(@Query('startDate') startDate?: string, @Query('endDate') endDate?: string) {
    return this.books.exceptions({ startDate, endDate });
  }

  @Get('tally-check')
  @ApiOperation({ summary: 'Do the books tally: the ledger against itself and the other modules' })
  tallyCheck() {
    return this.tally.run();
  }

  // Under "approval" so it needs the finance approval permission: it changes the ledger.
  @Post('approval/post-missing')
  @ApiOperation({ summary: 'Post documents marked as posted that never reached the ledger' })
  postMissing() {
    return this.tally.postMissing();
  }
}
