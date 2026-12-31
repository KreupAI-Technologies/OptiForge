import {
  IsString,
  IsEnum,
  IsOptional,
  IsNumber,
  IsNotEmpty,
  IsDateString,
  IsObject,
  Max,
  Min,
  IsArray,
  ValidateNested,
  MaxLength,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { POType, PaymentTerms, DeliveryTerms } from '../entities/purchase-order.entity';

class POItemDto {
  @ApiProperty()
  @IsNumber()
  lineNumber: number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  itemId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  itemCode: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  itemName: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  description?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  uom: string;

  @ApiProperty()
  @IsNumber()
  @Type(() => Number)
  orderedQuantity: number;

  @ApiProperty()
  @IsNumber()
  @Type(() => Number)
  unitPrice: number;

  @ApiPropertyOptional()
  @IsNumber()
  @Type(() => Number)
  @IsOptional()
  discountPercentage?: number;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  requiredDate?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  accountCode?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  taxCode?: string;

  @ApiPropertyOptional()
  @IsNumber()
  @Type(() => Number)
  @IsOptional()
  taxRate?: number;
}

export class CreatePurchaseOrderDto {
  /** Defaults to today. */
  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  poDate?: string;

  @ApiProperty()
  @IsDateString()
  @IsNotEmpty()
  deliveryDate: string;

  /** Defaults to Standard. */
  @ApiPropertyOptional({ enum: POType })
  @IsEnum(POType)
  @IsOptional()
  poType?: POType;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  prNumber?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  rfqNumber?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  vendorId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  vendorName: string;

  /** Defaults to the main warehouse. */
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  deliveryAddress?: string;

  @ApiPropertyOptional({ enum: DeliveryTerms })
  @IsEnum(DeliveryTerms)
  @IsOptional()
  deliveryTerms?: DeliveryTerms;

  @ApiPropertyOptional({ enum: PaymentTerms })
  @IsEnum(PaymentTerms)
  @IsOptional()
  paymentTerms?: PaymentTerms;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  currency?: string;

  @ApiProperty({ type: [POItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => POItemDto)
  items: POItemDto[];

  /** Defaults to the signed-in user. */
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  buyerId?: string;

  /** Defaults to the signed-in user. */
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  buyerName?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(100)
  prId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(100)
  costCenter?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(100)
  project?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  department?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  termsAndConditions?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  notes?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  vendorAddress?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(100)
  vendorContactPerson?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(100)
  vendorPhone?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(100)
  vendorEmail?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(100)
  shippingMethod?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  specialInstructions?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  packingInstructions?: string;

  /** Discount on the whole order, after the line discounts and before tax: a percent or an amount. */
  @ApiPropertyOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  @Type(() => Number)
  @IsOptional()
  discountPercentage?: number;

  @ApiPropertyOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  @IsOptional()
  discountAmount?: number;

  /** What the order forms ask beyond the columns (delivery schedule, quality specifications, insurance, ...). */
  @ApiPropertyOptional()
  @IsObject()
  @IsOptional()
  formDetails?: Record<string, unknown>;
}
