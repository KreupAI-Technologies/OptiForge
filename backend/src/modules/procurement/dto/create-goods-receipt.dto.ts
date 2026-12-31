import {
  IsString,
  IsEnum,
  IsNotEmpty,
  IsDateString,
  IsArray,
  IsOptional,
  IsBoolean,
  IsIn,
  IsNumber,
  Min,
  MaxLength,
  ArrayMinSize,
  ArrayMaxSize,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional, PartialType, PickType } from '@nestjs/swagger';
import { GRNType } from '../entities/goods-receipt.entity';
import { ReturnReason } from '../entities/purchase-return.entity';

export class CreateGoodsReceiptDto {
  @ApiProperty()
  @IsDateString()
  @IsNotEmpty()
  grnDate: string;

  @ApiProperty({ enum: GRNType })
  @IsEnum(GRNType)
  @IsNotEmpty()
  grnType: GRNType;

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

  @ApiPropertyOptional({ description: 'Defaults to the vendor id' })
  @IsString()
  @IsOptional()
  vendorCode?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  deliveryNoteNumber?: string;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  deliveryNoteDate?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  warehouseId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  warehouseName: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  receivedBy: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  receivedByName: string;

  @ApiProperty()
  @IsArray()
  items: any[];

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  requiresQualityCheck?: boolean;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateGoodsReceiptLineDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  id: string;

  /** Must match what was received; a different quantity is a new receipt. */
  @IsOptional()
  @IsNumber()
  @Min(0)
  receivedQuantity?: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  batchNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  locationId?: string;
}

export class GoodsReceiptResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  grnNumber: string;

  @ApiProperty()
  grnDate: Date;

  @ApiProperty()
  status: string;

  @ApiProperty()
  grnType: string;

  @ApiProperty()
  vendorName: string;

  @ApiProperty()
  warehouseName: string;

  @ApiProperty()
  totalReceivedAmount: number;

  @ApiProperty()
  totalAcceptedAmount: number;

  @ApiProperty()
  isPostedToInventory: boolean;

  @ApiProperty()
  createdAt: Date;

  // Detail fields (GAP-23): what the GRN view and inspection screens show.
  vendorId?: string;
  vendorCode?: string;
  purchaseOrderId?: string;
  poNumber?: string;
  warehouseId?: string;
  deliveryNoteNumber?: string;
  receivedByName?: string;
  receiptDateTime?: Date;
  deliveryNoteDate?: Date;
  vehicleNumber?: string;
  driverName?: string;
  driverPhone?: string;
  transporterName?: string;
  lrNumber?: string;
  lrDate?: Date;
  gateEntryNumber?: string;
  invoiceValue?: number;

  @ApiPropertyOptional()
  freightCharges?: number;

  @ApiPropertyOptional()
  freightPaidBy?: string;
  notes?: string;
  qualityCheckCompleted?: boolean;
  qualityCheckPassed?: boolean;
  qualityCheckRemarks?: string;
  items?: GoodsReceiptItemView[];
}

export interface GoodsReceiptItemView {
  id: string;
  lineNumber: number;
  itemId: string;
  itemCode: string;
  itemName: string;
  description?: string;
  unit: string;
  orderedQuantity: number;
  receivedQuantity: number;
  acceptedQuantity: number;
  rejectedQuantity: number;
  unitPrice: number;
  batchNumber?: string;
  lotNumber?: string;
  binLocation?: string;
  notes?: string;
  serialNumber?: string;
  status: string;
  qualityCheckNotes?: string;
  rejectionReason?: string;
  isReturnedToVendor: boolean;
  purchaseReturnNumber?: string;
}

export class GRNQualityCheckLineDto {
  /** Goods receipt line id. */
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  itemId: string;

  @IsOptional()
  @IsIn(['Passed', 'Failed', 'Conditional Pass'])
  result?: 'Passed' | 'Failed' | 'Conditional Pass';

  @IsOptional()
  @IsString()
  @MaxLength(100)
  batchNumber?: string;

  /** Comma-separated when the line covers several units. */
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  serialNumber?: string;

  @IsNumber()
  @Min(0)
  acceptedQuantity: number;

  @IsNumber()
  @Min(0)
  rejectedQuantity: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  rejectionReason?: string;
}

/** Inspection result per received line: how much was accepted and rejected. */
export class GRNQualityCheckDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => GRNQualityCheckLineDto)
  items: GRNQualityCheckLineDto[];

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  overallNotes?: string;
}

export class ReturnRejectedGoodsDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  reason: string;

  @IsOptional()
  @IsEnum(ReturnReason)
  returnReason?: ReturnReason;
}

export class GRNFromPOLineDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  poItemId: string;

  @IsNumber()
  @Min(0)
  receivedQuantity: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  batchNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  lotNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  binLocation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

/** Receive goods against a purchase order (GAP-23). */
export class CreateGRNFromPODto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  purchaseOrderId: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  deliveryNoteNumber?: string;

  @IsOptional()
  @IsDateString()
  deliveryDate?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  warehouseId: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  warehouseName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  notes?: string;

  /** Day and time the goods arrived; now when left out. */
  @IsOptional()
  @IsDateString()
  receivedAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  vehicleNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  driverName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  driverPhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  transporterName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  lrNumber?: string;

  @IsOptional()
  @IsDateString()
  lrDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  gateEntryNumber?: string;

  /** Value on the vendor's invoice or delivery note. */
  @IsOptional()
  @IsNumber()
  @Min(0)
  invoiceValue?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  freightCharges?: number;

  @IsOptional()
  @IsIn(['vendor', 'company'])
  freightPaidBy?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => GRNFromPOLineDto)
  items: GRNFromPOLineDto[];
}

/** What arrived with the goods, which can be corrected until the inspection. */
class GRNArrivalDto extends PartialType(
  PickType(CreateGRNFromPODto, [
    'deliveryNoteNumber',
    'deliveryDate',
    'notes',
    'receivedAt',
    'vehicleNumber',
    'driverName',
    'driverPhone',
    'transporterName',
    'lrNumber',
    'lrDate',
    'gateEntryNumber',
    'invoiceValue',
    'freightCharges',
    'freightPaidBy',
  ] as const),
) {}

/** Corrections before inspection: the arrival details, batch numbers and bins; not the quantities. */
export class UpdateGoodsReceiptDto extends GRNArrivalDto {
  @IsOptional()
  @IsDateString()
  grnDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  receivedByName?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => UpdateGoodsReceiptLineDto)
  items?: UpdateGoodsReceiptLineDto[];
}
