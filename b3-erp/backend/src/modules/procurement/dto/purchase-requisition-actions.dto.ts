import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { DeliveryTerms, PaymentTerms } from '../entities/purchase-order.entity';

/** Approver identity comes from the login, not the body. */
export class ApprovePurchaseRequisitionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class RejectPurchaseRequisitionDto {
  @ApiProperty({ description: 'Why the requisition is rejected' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  reason: string;
}

export class RequestPurchaseRequisitionInfoDto {
  @ApiProperty({ description: 'What information is needed' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  message: string;
}

export class CancelPurchaseRequisitionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  reason?: string;
}

/**
 * Turning an approved requisition into a draft purchase order. The PO lines
 * are the requisition lines; the buyer picks the vendor (an existing vendor
 * record, by id and name) and where it is delivered.
 */
export class ConvertRequisitionToPoDto {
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
  @MaxLength(2000)
  deliveryAddress?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  deliveryDate?: string;

  @ApiPropertyOptional({ enum: PaymentTerms })
  @IsOptional()
  @IsEnum(PaymentTerms)
  paymentTerms?: PaymentTerms;

  @ApiPropertyOptional({ enum: DeliveryTerms })
  @IsOptional()
  @IsEnum(DeliveryTerms)
  deliveryTerms?: DeliveryTerms;

  @ApiPropertyOptional({ description: 'Tax rate applied to every line, percent' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  taxRate?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
