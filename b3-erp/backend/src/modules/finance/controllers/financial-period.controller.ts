import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { FinancialPeriodService } from '../services/financial-period.service';
import { ProfitCenterService } from '../services/profit-center.service';

class PeriodNoteDto {
  @IsString()
  @IsOptional()
  @MaxLength(1000)
  notes?: string;
}

class ReopenPeriodDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reason: string;
}

class ChecklistTaskDto {
  @IsBoolean()
  completed: boolean;
}

/** Period control (close, lock, reopen, financial years) and profit-center results. */
@ApiTags('Finance - Periods')
@Controller('finance')
export class FinancialPeriodController {
  constructor(
    private readonly periods: FinancialPeriodService,
    private readonly profitCenters: ProfitCenterService,
  ) {}

  @Get('profit-centers/performance')
  @ApiOperation({
    summary:
      'Revenue, direct and operating costs and profit per profit center, from the posted ledger',
  })
  profitCenterPerformance(@Query('from') from?: string, @Query('to') to?: string) {
    return this.profitCenters.performance(from, to);
  }

  @Post('financial-periods/:id/close')
  @ApiOperation({ summary: 'Close a period: postings dated in it are refused from then on' })
  close(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PeriodNoteDto) {
    return this.periods.close(id, dto.notes);
  }

  @Post('financial-periods/:id/checklist/:index')
  @ApiOperation({ summary: 'Tick or untick a close-checklist task' })
  checklistTask(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('index', ParseIntPipe) index: number,
    @Body() dto: ChecklistTaskDto,
  ) {
    return this.periods.setChecklistTask(id, index, dto.completed);
  }

  @Post('financial-periods/:id/lock')
  @ApiOperation({ summary: 'Lock a closed period for good' })
  lock(@Param('id', ParseUUIDPipe) id: string) {
    return this.periods.lock(id);
  }

  @Post('financial-periods/:id/reopen')
  @ApiOperation({ summary: 'Reopen a closed (not locked) period, with a reason' })
  reopen(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReopenPeriodDto) {
    return this.periods.reopen(id, dto.reason);
  }

  @Post('financial-years/:id/generate-periods')
  @ApiOperation({ summary: 'Create the missing monthly periods of a financial year' })
  generate(@Param('id', ParseUUIDPipe) id: string) {
    return this.periods.generateMonthlyPeriods(id);
  }

  @Post('financial-years/:id/close')
  @ApiOperation({ summary: 'Close a financial year once all its periods are closed' })
  closeYear(@Param('id', ParseUUIDPipe) id: string) {
    return this.periods.closeYear(id);
  }
}
