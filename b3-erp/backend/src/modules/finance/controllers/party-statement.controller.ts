import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { PartyStatementService } from '../services/party-statement.service';

class SendStatementDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @IsEmail({}, { each: true })
  to: string[];

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  toDate?: string;

  @IsOptional()
  @IsIn(['Customer', 'Vendor'])
  side?: 'Customer' | 'Vendor';

  @IsOptional()
  @IsString()
  @MaxLength(200)
  subject?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  message?: string;
}

@ApiTags('Finance - Statements')
@Controller('finance/statements')
export class PartyStatementController {
  constructor(private readonly statements: PartyStatementService) {}

  @Get(':partyId')
  @ApiOperation({
    summary: 'Statement of account for a customer or vendor, from the posted ledger',
  })
  @ApiQuery({
    name: 'from',
    required: false,
    description: 'YYYY-MM-DD, default first of the month',
  })
  @ApiQuery({ name: 'to', required: false, description: 'YYYY-MM-DD, default today' })
  @ApiQuery({ name: 'side', required: false, enum: ['Customer', 'Vendor'] })
  get(
    @Param('partyId') partyId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('side') side?: 'Customer' | 'Vendor',
  ) {
    return this.statements.statement(partyId, { from, to, side });
  }

  @Post(':partyId/send')
  @ApiOperation({ summary: 'Email the statement of account' })
  send(@Param('partyId') partyId: string, @Body() body: SendStatementDto) {
    return this.statements.send(partyId, body);
  }
}
