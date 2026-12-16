import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ContractStatus, ContractType } from '../entities/vendor-contract.entity';

/** Vendor contract lifecycle DTOs (GAP-23). */
export class CreateVendorContractDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @ApiPropertyOptional({ enum: ContractType })
  @IsOptional()
  @IsEnum(ContractType)
  contractType?: ContractType;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  vendorId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  vendorName: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(50)
  vendorCode?: string;

  @ApiProperty()
  @IsDateString()
  startDate: string;

  @ApiProperty()
  @IsDateString()
  endDate: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  totalValue?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(3)
  currency?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  paymentTerms?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  department?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autoRenewal?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  renewalNoticeDays?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  renewalTerms?: string;
}

/** Editable while the contract is a draft (or sent back to draft). */
export class UpdateVendorContractDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(255) title?: string;
  @IsOptional() @IsString() @MaxLength(5000) description?: string;
  @IsOptional() @IsEnum(ContractType) contractType?: ContractType;
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(100) vendorId?: string;
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(255) vendorName?: string;
  @IsOptional() @IsString() @MaxLength(50) vendorCode?: string;
  @IsOptional() @IsDateString() startDate?: string;
  @IsOptional() @IsDateString() endDate?: string;
  @IsOptional() @IsNumber() @Min(0) totalValue?: number;
  @IsOptional() @IsString() @MaxLength(3) currency?: string;
  @IsOptional() @IsString() @MaxLength(100) paymentTerms?: string;
  @IsOptional() @IsString() @MaxLength(100) department?: string;
  @IsOptional() @IsBoolean() autoRenewal?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) renewalNoticeDays?: number;
  @IsOptional() @IsString() @MaxLength(5000) renewalTerms?: string;
}

export class VendorContractListQueryDto {
  @IsOptional() @IsEnum(ContractStatus) status?: ContractStatus;
  @IsOptional() @IsString() @MaxLength(100) vendorId?: string;
  @IsOptional() @IsEnum(ContractType) contractType?: ContractType;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) expiringWithinDays?: number;
}

export class ContractNoteDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class RejectContractDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  reason: string;
}

export class RenewContractDto {
  @ApiProperty()
  @IsDateString()
  newEndDate: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  newStartDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  newValue?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['automatic', 'negotiated', 'same_terms'])
  renewalType?: 'automatic' | 'negotiated' | 'same_terms';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class AmendContractDto {
  @ApiProperty()
  @IsIn(['value', 'terms', 'dates', 'scope', 'other'])
  amendmentType: 'value' | 'terms' | 'dates' | 'scope' | 'other';

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  description: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  effectiveDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  newValue?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  newEndDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  paymentTerms?: string;
}

export class TerminateContractDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  reason: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  terminationDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['mutual', 'breach', 'convenience', 'expiration'])
  terminationType?: 'mutual' | 'breach' | 'convenience' | 'expiration';

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  penaltyAmount?: number;
}
