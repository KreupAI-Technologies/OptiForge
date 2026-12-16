import { Type } from 'class-transformer';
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
  ValidateNested,
} from 'class-validator';
import { CLAIM_RESOLUTIONS } from '../entities/warranty-claim-record.entity';
import { WARRANTY_COVERAGE } from '../entities/warranty-record.entity';

export class CreateWarrantyDto {
  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  customerName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  customerContact?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  customerPhone?: string;

  @IsOptional()
  @IsEmail()
  customerEmail?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  productName: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  productCode?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  serialNumber: string;

  @IsDateString()
  purchaseDate: string;

  /** Defaults to the purchase date (or installation date when given). */
  @IsOptional()
  @IsDateString()
  warrantyStartDate?: string;

  @IsInt()
  @Min(1)
  @Max(240)
  durationMonths: number;

  @IsIn(WARRANTY_COVERAGE as unknown as string[])
  coverageType: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  warrantyTypeName?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxClaimsAllowed?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  maxClaimAmount?: number;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  purchaseInvoice?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  dealerName?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  exclusions?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  remarks?: string;
}

export class UpdateWarrantyDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  customerContact?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  customerPhone?: string;

  @IsOptional()
  @IsEmail()
  customerEmail?: string;

  @IsOptional()
  @IsIn(WARRANTY_COVERAGE as unknown as string[])
  coverageType?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxClaimsAllowed?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  maxClaimAmount?: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  dealerName?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  exclusions?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  remarks?: string;
}

export class ExtendWarrantyDto {
  @IsInt()
  @Min(1)
  @Max(120)
  months: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  cost?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class TransferWarrantyDto {
  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  customerName?: string;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason: string;
}

export class ReasonDto {
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  reason: string;
}

export class ClaimPartDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  partNumber?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  description: string;

  @IsNumber()
  @Min(0.01)
  quantity: number;

  @IsNumber()
  @Min(0)
  unitPrice: number;
}

export class CreateClaimDto {
  @IsString()
  @MinLength(3)
  @MaxLength(4000)
  issueDescription: string;

  /** When the product failed (default today); must fall inside the warranty period. */
  @IsOptional()
  @IsDateString()
  failureDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  defectType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  failureMode?: string;

  @IsOptional()
  @IsString()
  serviceRequestId?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ClaimPartDto)
  partsReplaced?: ClaimPartDto[];

  @IsOptional()
  @IsNumber()
  @Min(0)
  laborCost?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  otherCosts?: number;
}

export class ReviewClaimDto {
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  investigationNotes?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  rootCause?: string;

  @IsOptional()
  @IsBoolean()
  isManufacturerDefect?: boolean;
}

export class ApproveClaimDto {
  /** Defaults to what the coverage pays (limited by the cap left). */
  @IsOptional()
  @IsNumber()
  @Min(0)
  approvedAmount?: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class CloseClaimDto {
  @IsIn(CLAIM_RESOLUTIONS as unknown as string[])
  resolutionType: string;

  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  resolution: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  vendorClaimNumber?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  vendorClaimAmount?: number;
}
