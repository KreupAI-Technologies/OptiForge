import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export const CONTRACT_TYPES = ['annual', 'spot', 'project'] as const;

/** A carrier contract as the contracts screen creates it (always a draft). */
export class CreateCarrierContractDto {
  @ApiProperty({ description: 'Carrier (logistics_carriers.id)' })
  @IsString()
  @IsNotEmpty()
  carrierId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  contractName: string;

  @ApiProperty({ enum: CONTRACT_TYPES })
  @IsIn(CONTRACT_TYPES as unknown as string[])
  contractType: string;

  @ApiProperty({ example: '2027-01-01' })
  @IsISO8601()
  startDate: string;

  @ApiProperty({ example: '2027-12-31' })
  @IsISO8601()
  endDate: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autoRenew?: boolean;

  @ApiPropertyOptional({ description: 'Minimum guaranteed spend (contract value)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  minimumGuarantee?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  volumeCommitment?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(30)
  volumeUnit?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  paymentTerms?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  creditDays?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  liabilityLimit?: number;

  @ApiPropertyOptional({ description: 'Service level, e.g. "98% on-time, 48h claims"' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  sla?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  penaltyClause?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  specialTerms?: string;
}

export class UpdateCarrierContractDto extends PartialType(CreateCarrierContractDto) {}

export class TerminateCarrierContractDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reason: string;
}

export class RejectCarrierContractDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

/** Edit of a carrier rate card line. */
export class UpdateCarrierRateDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  baseRate?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  perKgRate?: number;

  @ApiPropertyOptional({ description: 'Fuel surcharge %' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  fuelSurcharge?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  minWeight?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  maxWeight?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(50)
  serviceType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601()
  effectiveFrom?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601()
  effectiveTo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
