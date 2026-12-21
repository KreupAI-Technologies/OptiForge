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
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  MatchDto,
  ReconciliationNoteDto,
  StartReconciliationDto,
  StatementAdjustmentDto,
  UnmatchDto,
} from '../dto';
import { BankReconciliationService } from '../services/bank-reconciliation.service';

@ApiTags('Finance - Bank Reconciliation')
@Controller('finance/bank-reconciliations')
export class BankReconciliationController {
  constructor(private readonly service: BankReconciliationService) {}

  @Get()
  list(@Query('bankAccountId') bankAccountId?: string) {
    return this.service.list(bankAccountId);
  }

  @Post()
  @ApiOperation({ summary: 'Start reconciling a bank statement period' })
  start(@Body() dto: StartReconciliationDto) {
    return this.service.start(dto);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Statement lines, ledger lines, matches and the reconciliation proof' })
  workspace(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.workspace(id);
  }

  @Post(':id/auto-match')
  autoMatch(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.autoMatch(id);
  }

  @Post(':id/match')
  match(@Param('id', ParseUUIDPipe) id: string, @Body() dto: MatchDto) {
    return this.service.match(id, dto);
  }

  @Post(':id/unmatch')
  unmatch(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UnmatchDto) {
    return this.service.unmatch(id, dto.matchGroup);
  }

  @Post(':id/adjustments')
  @ApiOperation({
    summary: 'Post an unmatched statement line (charges, interest) to the books and match it',
  })
  adjust(@Param('id', ParseUUIDPipe) id: string, @Body() dto: StatementAdjustmentDto) {
    return this.service.postAdjustment(id, dto);
  }

  @Post(':id/complete')
  complete(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReconciliationNoteDto) {
    return this.service.complete(id, dto.notes);
  }

  @Post(':id/approve')
  approve(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReconciliationNoteDto) {
    return this.service.approve(id, dto.notes);
  }

  @Post(':id/reopen')
  reopen(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.reopen(id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  cancel(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.cancel(id);
  }
}
