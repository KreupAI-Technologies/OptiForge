import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class StatementLineDto {
  @ApiProperty({ description: 'Transaction date (YYYY-MM-DD)' })
  @IsDateString()
  transactionDate: string;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  valueDate?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  description: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(100)
  referenceNumber?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(100)
  chequeNumber?: string;

  @ApiPropertyOptional({ description: 'Money out of the account (withdrawal)' })
  @IsNumber()
  @Min(0)
  @IsOptional()
  @Type(() => Number)
  debitAmount?: number;

  @ApiPropertyOptional({ description: 'Money into the account (deposit)' })
  @IsNumber()
  @Min(0)
  @IsOptional()
  @Type(() => Number)
  creditAmount?: number;

  @ApiPropertyOptional({ description: 'Running balance printed on the statement' })
  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  balance?: number;
}

export class ImportStatementDto {
  @ApiProperty({ type: [StatementLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5000)
  @ValidateNested({ each: true })
  @Type(() => StatementLineDto)
  lines: StatementLineDto[];
}

export class StartReconciliationDto {
  @ApiProperty()
  @IsUUID()
  bankAccountId: string;

  @ApiProperty()
  @IsDateString()
  statementStartDate: string;

  @ApiProperty()
  @IsDateString()
  statementEndDate: string;

  @ApiProperty({ description: 'Opening balance printed on the bank statement' })
  @IsNumber()
  @Type(() => Number)
  openingBalancePerBank: number;

  @ApiProperty({ description: 'Closing balance printed on the bank statement' })
  @IsNumber()
  @Type(() => Number)
  closingBalancePerBank: number;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(2000)
  notes?: string;
}

export class MatchDto {
  @ApiProperty({ description: 'Bank statement lines', type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true })
  statementLineIds: string[];

  @ApiProperty({ description: 'General-ledger lines on the bank account', type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true })
  generalLedgerIds: string[];

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(500)
  notes?: string;
}

export class UnmatchDto {
  @ApiProperty()
  @IsUUID()
  matchGroup: string;
}

export class StatementAdjustmentDto {
  @ApiProperty({
    description: 'Unmatched statement line to record in the books (bank charges, interest)',
  })
  @IsUUID()
  statementLineId: string;

  @ApiProperty({
    description: 'Ledger account for the other side, e.g. bank charges or interest income',
  })
  @IsUUID()
  accountId: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(500)
  description?: string;
}

export class ReconciliationNoteDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(2000)
  notes?: string;
}
