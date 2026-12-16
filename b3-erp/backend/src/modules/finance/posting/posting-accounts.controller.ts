import { Body, Controller, Get, Param, ParseUUIDPipe, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PostingAccountsService } from './posting-accounts.service';

/** Which ledger account each automatic posting uses, for the signed-in company (GAP-14). */
@ApiTags('Finance - Posting Accounts')
@Controller('finance/posting-accounts')
export class PostingAccountsController {
  constructor(private readonly service: PostingAccountsService) {}

  @Get()
  @ApiOperation({ summary: 'List posting keys and the account each one posts to' })
  list() {
    return this.service.list();
  }

  @Put(':key')
  @ApiOperation({ summary: 'Point a posting key at one of the company accounts' })
  set(@Param('key') key: string, @Body('accountId', new ParseUUIDPipe()) accountId: string) {
    return this.service.set(key, accountId);
  }
}
