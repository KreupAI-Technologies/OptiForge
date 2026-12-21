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
import { PurchaseReturnStatus, ReturnReason } from '../entities/purchase-return.entity';
import { PaginationDto } from '../../../common/dto/pagination.dto';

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
  purchaseOrderId?: string;
  purchaseOrderNumber?: string;
  vendorCode?: string;
  currency?: string;
  subtotal?: number;
  taxAmount?: number;
  notes?: string;
  createdBy?: string;
  updatedAt?: Date;
  /** Lifecycle, for the status timeline. */
  approvedBy?: string | null;
  approvedAt?: Date | null;
  approvalNotes?: string | null;
  rejectedBy?: string | null;
  rejectedAt?: Date | null;
  rejectionReason?: string | null;
  dispatchDate?: Date | null;
  dispatchedBy?: string | null;
  vehicleNumber?: string | null;
  driverName?: string | null;
  transporterName?: string | null;
  lrNumber?: string | null;
  eWayBillNumber?: string | null;
  inventoryAdjustedAt?: Date | null;
  vendorAcknowledgmentDate?: Date | null;
  vendorAcknowledgmentReference?: string | null;
  vendorAcknowledgmentRemarks?: string | null;
  vendorAcknowledgedBy?: string | null;
  vendorAcknowledgedAt?: Date | null;
  creditNoteDate?: Date | null;
}

/** List filters (GAP-23): status, vendor, free text, paging. */
export class PurchaseReturnQueryDto extends PaginationDto {
  @IsOptional()
  @IsEnum(PurchaseReturnStatus)
  status?: PurchaseReturnStatus;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  vendorId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  goodsReceiptId?: string;

  /** Return number, vendor name or goods receipt number. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}

/** Return the rejected goods of an inspected goods receipt. */
export class CreatePurchaseReturnFromGrnDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  goodsReceiptId: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  reason: string;

  @IsOptional()
  @IsEnum(ReturnReason)
  returnReason?: ReturnReason;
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

/** The vendor confirmed the returned goods arrived (Dispatched → Received by Vendor). */
export class VendorReceivedPurchaseReturnDto {
  @IsOptional() @IsDateString() receivedDate?: string;
  @IsOptional() @IsString() @MaxLength(100) reference?: string;
  @IsOptional() @IsString() @MaxLength(2000) remarks?: string;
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
