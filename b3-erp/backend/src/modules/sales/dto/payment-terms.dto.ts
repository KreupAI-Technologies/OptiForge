import {
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PaymentTermsStatus } from '../entities/payment-terms.entity';

export class CreatePaymentTermsDto {
  @IsString()
  @MaxLength(30)
  code: string;

  @IsString()
  @MaxLength(120)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsInt()
  @Min(0)
  @Max(3650)
  dueDays: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  discountPercent?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3650)
  discountDays?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  advancePercent?: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  balanceCondition?: string;

  @IsOptional()
  @IsEnum(PaymentTermsStatus)
  status?: PaymentTermsStatus;
}

export class UpdatePaymentTermsDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3650)
  dueDays?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  discountPercent?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3650)
  discountDays?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  advancePercent?: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  balanceCondition?: string;

  @IsOptional()
  @IsEnum(PaymentTermsStatus)
  status?: PaymentTermsStatus;
}
