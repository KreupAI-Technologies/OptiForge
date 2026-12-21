import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class ReturnLineDto {
  @IsString()
  orderItemId!: string;

  @IsNumber()
  @Min(0)
  quantity!: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class CreateSalesReturnDto {
  @IsUUID()
  orderId!: string;

  @IsOptional()
  @IsIn(['refund', 'replacement'])
  resolution?: 'refund' | 'replacement';

  @IsOptional()
  @IsString()
  @MaxLength(100)
  reasonCategory?: string;

  @IsString()
  @MaxLength(500)
  returnReason!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  restockingFee?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  shippingRefund?: number;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ReturnLineDto)
  lines!: ReturnLineDto[];
}

export class RejectSalesReturnDto {
  @IsString()
  @MaxLength(500)
  reason!: string;
}

export class ReceiveLineDto {
  @IsString()
  id!: string;

  @IsNumber()
  @Min(0)
  receivedQuantity!: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  condition?: string;
}

export class ReceiveSalesReturnDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  carrier?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  trackingNumber?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReceiveLineDto)
  lines!: ReceiveLineDto[];
}

export class InspectLineDto {
  @IsString()
  id!: string;

  @IsIn(['pass', 'fail'])
  inspectionResult!: 'pass' | 'fail';

  @IsIn(['restock', 'scrap', 'repair'])
  disposition!: 'restock' | 'scrap' | 'repair';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class InspectSalesReturnDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InspectLineDto)
  lines!: InspectLineDto[];
}

export class CompleteSalesReturnDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  warehouseId?: string;
}
