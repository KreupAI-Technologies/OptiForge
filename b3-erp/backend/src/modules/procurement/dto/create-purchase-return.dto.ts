import {
  IsString,
  IsEnum,
  IsNotEmpty,
  IsDateString,
  IsArray,
  IsOptional,
  IsNumber,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ReturnReason } from '../entities/purchase-return.entity';

export class CreatePurchaseReturnDto {
  @ApiProperty()
  @IsDateString()
  @IsNotEmpty()
  returnDate: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  goodsReceiptId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  purchaseOrderId?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  vendorId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  vendorName: string;

  @ApiProperty({ enum: ReturnReason })
  @IsEnum(ReturnReason)
  @IsNotEmpty()
  returnReason: ReturnReason;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  returnReasonDescription: string;

  @ApiProperty()
  @IsArray()
  items: any[];

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdatePurchaseReturnDto extends CreatePurchaseReturnDto {}

export class PurchaseReturnResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  returnNumber: string;

  @ApiProperty()
  returnDate: Date;

  @ApiProperty()
  status: string;

  @ApiProperty()
  vendorName: string;

  @ApiProperty()
  returnReason: string;

  @ApiProperty()
  totalAmount: number;

  @ApiProperty()
  isApproved: boolean;

  @ApiProperty()
  isCreditNoteReceived: boolean;

  @ApiProperty()
  createdAt: Date;

  goodsReceiptId?: string;
  goodsReceiptNumber?: string;
  vendorId?: string;
  returnReasonDescription?: string;
  items?: unknown[];
  creditNoteNumber?: string;
  creditNoteAmount?: number;
  /** The supplier debit note raised on dispatch. */
  debitNoteId?: string | null;
  debitNoteNumber?: string | null;
  /** The returned stock was queued to leave the warehouse on dispatch. */
  isInventoryAdjusted?: boolean;
}

/** Purchase return lifecycle (GAP-23). */
export class PurchaseReturnNoteDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class RejectPurchaseReturnDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  reason: string;
}

export class DispatchPurchaseReturnDto {
  @IsOptional() @IsDateString() dispatchDate?: string;
  @IsOptional() @IsString() @MaxLength(50) vehicleNumber?: string;
  @IsOptional() @IsString() @MaxLength(100) driverName?: string;
  @IsOptional() @IsString() @MaxLength(255) transporterName?: string;
  @IsOptional() @IsString() @MaxLength(100) lrNumber?: string;
  @IsOptional() @IsString() @MaxLength(100) eWayBillNumber?: string;
}

export class CompletePurchaseReturnDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  creditNoteNumber: string;

  @IsNumber()
  @Min(0)
  creditNoteAmount: number;

  @IsOptional()
  @IsDateString()
  creditNoteDate?: string;
}
