import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CreateBankAccountDto, ImportStatementDto, UpdateBankAccountDto } from '../dto';
import { BankAccountService } from '../services/bank-account.service';
import { BankReconciliationService } from '../services/bank-reconciliation.service';

@ApiTags('Finance - Bank Accounts')
@Controller('finance/bank-accounts')
export class BankAccountController {
  constructor(
    private readonly accounts: BankAccountService,
    private readonly reconciliation: BankReconciliationService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Bank accounts with their ledger (book) balance' })
  findAll(@Query('status') status?: string) {
    return this.accounts.findAll(status);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.accounts.findOne(id);
  }

  @Post()
  create(@Body() dto: CreateBankAccountDto) {
    return this.accounts.create(dto);
  }

  @Put(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBankAccountDto) {
    return this.accounts.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.accounts.remove(id);
  }

  @Get(':id/statement-lines')
  @ApiOperation({ summary: 'Imported bank statement lines' })
  statementLines(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('unmatched') unmatched?: string,
  ) {
    return this.reconciliation.listStatementLines(id, {
      from,
      to,
      unmatched: unmatched === 'true',
    });
  }

  @Post(':id/statement-lines')
  @ApiOperation({ summary: 'Import bank statement lines (duplicates are skipped)' })
  importStatement(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ImportStatementDto) {
    return this.reconciliation.importStatement(id, dto);
  }

  @Delete(':id/statement-lines/:lineId')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteStatementLine(@Param('lineId', ParseUUIDPipe) lineId: string) {
    return this.reconciliation.deleteStatementLine(lineId);
  }
}
