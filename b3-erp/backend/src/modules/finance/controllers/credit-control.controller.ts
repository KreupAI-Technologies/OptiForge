import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { CreditControlService } from '../services/credit-control.service';

class CreditCheckDto {
  @IsString()
  @IsNotEmpty()
  customerId: string;

  @IsNumber()
  @Min(0)
  @Type(() => Number)
  amount: number;
}

class ReasonDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reason: string;
}

class LimitRequestDto {
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  requestedLimit: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  justification: string;

  @IsIn(['low', 'normal', 'high', 'urgent'])
  @IsOptional()
  urgency?: string;
}

class DecisionDto {
  @IsBoolean()
  approve: boolean;

  @IsNumber()
  @Min(0)
  @IsOptional()
  @Type(() => Number)
  approvedLimit?: number;

  @IsString()
  @IsOptional()
  @MaxLength(2000)
  notes?: string;

  @IsDateString()
  @IsOptional()
  effectiveDate?: string;
}

@ApiTags('Finance - Credit Control')
@Controller('finance/credit-control')
export class CreditControlController {
  constructor(private readonly service: CreditControlService) {}

  @Get()
  @ApiOperation({
    summary: 'Customers with a credit limit and their live exposure (open receivables)',
  })
  positions() {
    return this.service.positions();
  }

  @Post('check')
  @ApiOperation({ summary: 'Would this amount fit within the customer credit limit?' })
  check(@Body() dto: CreditCheckDto) {
    return this.service.check(dto.customerId, dto.amount);
  }

  @Get('requests')
  requests(@Query('status') status?: string) {
    return this.service.listRequests(status);
  }

  @Post('requests/:requestId/decide')
  @ApiOperation({ summary: 'Approve or reject a credit limit change (not by the requester)' })
  decide(@Param('requestId', ParseUUIDPipe) requestId: string, @Body() dto: DecisionDto) {
    return this.service.decide(requestId, dto);
  }

  @Post('requests/:requestId/cancel')
  cancel(@Param('requestId', ParseUUIDPipe) requestId: string) {
    return this.service.cancelRequest(requestId);
  }

  @Get(':id')
  position(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.positionFor(id);
  }

  @Post(':id/hold')
  hold(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto) {
    return this.service.hold(id, dto.reason);
  }

  @Post(':id/release')
  release(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto) {
    return this.service.release(id, dto.reason);
  }

  @Post(':id/requests')
  @ApiOperation({ summary: 'Request a credit limit change' })
  request(@Param('id', ParseUUIDPipe) id: string, @Body() dto: LimitRequestDto) {
    return this.service.requestChange(id, dto);
  }
}
