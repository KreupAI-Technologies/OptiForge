import {
  IsString,
  IsEnum,
  IsNotEmpty,
  IsDateString,
  IsArray,
  IsOptional,
  IsBoolean,
  IsNumber,
  Min,
  Max,
  MaxLength,
  ArrayMinSize,
  ArrayMaxSize,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { InvoiceType } from '../entities/purchase-invoice.entity';

/**
 * One billed line. Amounts (line total, tax, total) are computed by the server
 * from quantity, price, discount and tax rate; when the line names a purchase
 * order line, missing item details and the tax rate come from that line.
 */
export class PurchaseInvoiceLineDto {
  @ApiPropertyOptional({ description: 'Purchase order line id' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  poItemId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  grnItemId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  itemId?: string;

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
  uom?: string;

  @ApiPropertyOptional({ description: 'Quantity billed' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  invoicedQuantity?: number;

  @ApiPropertyOptional({ description: 'Alias of invoicedQuantity for older clients' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  quantity?: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  unitPrice: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  discountPercentage?: number;

  @ApiPropertyOptional({ description: 'Tax rate in percent; defaults to the order line rate' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  taxRate?: number;

  @ApiPropertyOptional({ description: 'Tax amount as billed; computed from the rate when absent' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  taxAmount?: number;

  @ApiPropertyOptional({
    description: 'Accepted for older clients and ignored: the server computes it',
  })
  @IsOptional()
  @IsNumber()
  totalAmount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(30)
  taxCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(50)
  accountCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  costCenter?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  project?: string;
}

export class CreatePurchaseInvoiceDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  vendorInvoiceNumber: string;

  @ApiProperty()
  @IsDateString()
  @IsNotEmpty()
  invoiceDate: string;

  @ApiProperty()
  @IsDateString()
  @IsNotEmpty()
  dueDate: string;

  @ApiProperty({ enum: InvoiceType })
  @IsEnum(InvoiceType)
  @IsNotEmpty()
  invoiceType: InvoiceType;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  purchaseOrderId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  purchaseOrderNumber?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  vendorId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  vendorName: string;

  @ApiProperty({ type: [PurchaseInvoiceLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => PurchaseInvoiceLineDto)
  items: PurchaseInvoiceLineDto[];

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  currency?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  paymentTerms?: string;

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  isReverseCharge?: boolean;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdatePurchaseInvoiceDto extends CreatePurchaseInvoiceDto {}

export class PurchaseInvoiceResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  internalInvoiceNumber: string;

  @ApiProperty()
  vendorInvoiceNumber: string;

  @ApiProperty()
  invoiceDate: Date;

  @ApiProperty()
  dueDate: Date;

  @ApiProperty()
  status: string;

  @ApiProperty()
  vendorName: string;

  @ApiProperty()
  totalAmount: number;

  @ApiProperty()
  paidAmount: number;

  @ApiProperty()
  balanceAmount: number;

  @ApiProperty()
  matchingStatus: string;

  @ApiProperty()
  isApproved: boolean;

  @ApiProperty()
  isPostedToAccounting: boolean;

  @ApiProperty()
  createdAt: Date;

  @ApiPropertyOptional() vendorId?: string;
  @ApiPropertyOptional() purchaseOrderId?: string;
  @ApiPropertyOptional() purchaseOrderNumber?: string;
  @ApiPropertyOptional() goodsReceipts?: any[];
  @ApiPropertyOptional() items?: any[];
  @ApiPropertyOptional() currency?: string;
  @ApiPropertyOptional() subtotal?: number;
  @ApiPropertyOptional() totalTaxAmount?: number;
  @ApiPropertyOptional() isMatched?: boolean;
  @ApiPropertyOptional() matchedAt?: Date;
  @ApiPropertyOptional() matchingDetails?: any[];
  @ApiPropertyOptional() matchingExceptions?: any[];
  @ApiPropertyOptional() approvedBy?: string;
  @ApiPropertyOptional() approverName?: string;
  @ApiPropertyOptional() approvedAt?: Date;
  @ApiPropertyOptional() approvalNotes?: string | null;
  @ApiPropertyOptional() rejectedBy?: string;
  @ApiPropertyOptional() rejectedAt?: Date;
  @ApiPropertyOptional() rejectionReason?: string;
  @ApiPropertyOptional() journalEntryNumber?: string;
  @ApiPropertyOptional() createdBy?: string;
  @ApiPropertyOptional() invoiceType?: string;
  @ApiPropertyOptional() debitNoteAmount?: number;
  @ApiPropertyOptional() purchaseReturnId?: string | null;
  @ApiPropertyOptional() againstInvoiceId?: string | null;
}
