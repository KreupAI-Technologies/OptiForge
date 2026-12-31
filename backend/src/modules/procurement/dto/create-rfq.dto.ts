import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * RFQ workflow DTOs (GAP-23). The shape is the one the procurement RFQ screens
 * send (frontend `procurement-rfq.service.ts`): an RFQ with item lines and the
 * invited vendors, then vendor quotes against it, a comparison, an award and a
 * purchase order made from the awarded quote.
 */

export const RFQ_VIEW_STATUSES = [
  'Draft',
  'Sent',
  'Responses Received',
  'Under Evaluation',
  'Awarded',
  'Cancelled',
  'Expired',
] as const;
export type RFQViewStatus = (typeof RFQ_VIEW_STATUSES)[number];

export class RFQItemInputDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  itemId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  itemCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  itemName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(30)
  unit?: string;

  @ApiProperty()
  @IsNumber()
  @Min(0.0001)
  quantity: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  specifications?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  targetPrice?: number;

  @ApiProperty()
  @IsDateString()
  requiredDate: string;
}

export class RFQVendorInputDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  vendorId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  vendorCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  vendorName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;
}

/** What the vendors are asked to quote under. */
export class RFQCommercialTermsDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  paymentTerms?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  deliveryTerms?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  incoterms?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  inspectionRequirements?: string;
}

/** Weight of each criterion in percent. */
export class RFQEvaluationWeightsDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  price?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  quality?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  deliveryTime?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  paymentTerms?: number;
}

export class CreateRFQDto {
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

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(50)
  prReference?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  projectId?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  department: string;

  @ApiProperty()
  @IsDateString()
  responseDeadline: string;

  @ApiProperty()
  @IsDateString()
  requiredDeliveryDate: string;

  @ApiProperty()
  @IsString()
  @MaxLength(10)
  currency: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  estimatedBudget?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  notes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  terms?: string;

  @IsOptional()
  @IsDateString()
  issueDate?: string;

  /** How many days a quote has to stay valid. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3650)
  validityDays?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => RFQCommercialTermsDto)
  commercialTerms?: RFQCommercialTermsDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => RFQEvaluationWeightsDto)
  evaluationCriteria?: RFQEvaluationWeightsDto;

  @ApiProperty({ type: [RFQItemInputDto] })
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => RFQItemInputDto)
  items: RFQItemInputDto[];

  /** Invited vendor ids; names come from `vendors` when the screen has them. */
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  vendorIds?: string[];

  @ApiPropertyOptional({ type: [RFQVendorInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => RFQVendorInputDto)
  vendors?: RFQVendorInputDto[];
}

export class UpdateRFQDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(50)
  prReference?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  projectId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  department?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  responseDeadline?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  requiredDeliveryDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(10)
  currency?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  estimatedBudget?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  notes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  terms?: string;

  @IsOptional()
  @IsDateString()
  issueDate?: string;

  /** How many days a quote has to stay valid. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3650)
  validityDays?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => RFQCommercialTermsDto)
  commercialTerms?: RFQCommercialTermsDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => RFQEvaluationWeightsDto)
  evaluationCriteria?: RFQEvaluationWeightsDto;

  @ApiPropertyOptional({ type: [RFQItemInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => RFQItemInputDto)
  items?: RFQItemInputDto[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  vendorIds?: string[];

  @ApiPropertyOptional({ type: [RFQVendorInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => RFQVendorInputDto)
  vendors?: RFQVendorInputDto[];
}

export class RFQListQueryDto {
  @IsOptional()
  @IsIn(RFQ_VIEW_STATUSES as unknown as string[])
  status?: RFQViewStatus;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  department?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  vendorId?: string;

  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @IsOptional()
  @IsDateString()
  toDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;
}

export class CancelRFQDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reason: string;
}

export class RFQQuoteItemInputDto {
  /** RFQ line id (`line-<n>`) or the RFQ line's item id. */
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  rfqItemId: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  unitPrice: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  quotedQuantity?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  leadTimeDays?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  remarks?: string;
}

export class RecordRFQQuoteDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  vendorId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  quoteNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  validUntil?: string;

  @ApiProperty({ type: [RFQQuoteItemInputDto] })
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => RFQQuoteItemInputDto)
  items: RFQQuoteItemInputDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  discountPercentage?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  taxAmount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  shippingCost?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  paymentTerms?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  deliveryTerms?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  warrantyTerms?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class EvaluateRFQQuoteDto {
  @ApiProperty()
  @IsNumber()
  @Min(0)
  score: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class AwardRFQDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  vendorId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  justification?: string;
}

export class ConvertRFQToPODto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  deliveryAddress?: string;
}
