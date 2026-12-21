import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  BILLING_FREQUENCIES,
  CONTRACT_COVERAGE,
  CONTRACT_TYPES,
} from '../entities/service-contract-record.entity';

export class ContractTermsDto {
  @IsOptional()
  @IsIn(CONTRACT_TYPES as unknown as string[])
  contractType?: string;

  @IsOptional()
  @IsIn(CONTRACT_COVERAGE as unknown as string[])
  coverageType?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  visitsIncluded?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  responseTimeHours?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  resolutionTimeHours?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  contractValue?: number;

  /** Tax rate in percent on the contract value. */
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(50)
  taxPercent?: number;

  @IsOptional()
  @IsIn(BILLING_FREQUENCIES as unknown as string[])
  billingFrequency?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  paymentTerms?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  inclusions?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  exclusions?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(8000)
  termsAndConditions?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  specialConditions?: string;

  @IsOptional()
  @IsBoolean()
  autoRenewal?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  renewalReminder?: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  customerContact?: string;

  @IsOptional()
  @IsEmail()
  customerEmail?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  customerPhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  billingAddress?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  remarks?: string;
}

export class CreateContractDto extends ContractTermsDto {
  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  customerName?: string;

  @IsIn(CONTRACT_TYPES as unknown as string[])
  declare contractType: string;

  @IsIn(CONTRACT_COVERAGE as unknown as string[])
  declare coverageType: string;

  @IsDateString()
  startDate: string;

  @IsInt()
  @Min(1)
  @Max(120)
  durationMonths: number;

  @IsNumber()
  @Min(0)
  declare contractValue: number;
}

export class RenewContractDto {
  /** Price change for the next period, in percent (e.g. 5 for +5%). */
  @IsOptional()
  @IsNumber()
  @Min(-50)
  @Max(100)
  priceChangePercent?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(120)
  durationMonths?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  visitsIncluded?: number;
}

export class ContractReasonDto {
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  reason: string;
}

export class ContractPaymentDto {
  @IsNumber()
  @Min(0.01)
  amount: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  reference?: string;
}
