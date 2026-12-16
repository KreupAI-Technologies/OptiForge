import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class DeliveryNoteLineDto {
  @IsString()
  orderItemId!: string;

  @IsNumber()
  @Min(0)
  quantity!: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  batchNumber?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  serialNumbers?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  remarks?: string;
}

export class CreateDeliveryNoteDto {
  @IsString()
  orderId!: string;

  @IsString()
  warehouseId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => DeliveryNoteLineDto)
  lines!: DeliveryNoteLineDto[];

  @IsOptional()
  @IsDateString()
  deliveryDate?: string;

  @IsOptional() @IsString() @MaxLength(120) carrier?: string;
  @IsOptional() @IsString() @MaxLength(120) trackingNumber?: string;
  @IsOptional() @IsString() @MaxLength(60) vehicleNumber?: string;
  @IsOptional() @IsString() @MaxLength(120) driverName?: string;
  @IsOptional() @IsString() @MaxLength(120) contactPerson?: string;
  @IsOptional() @IsString() @MaxLength(40) contactPhone?: string;
  @IsOptional() @IsString() @MaxLength(4000) notes?: string;
}

export class AcknowledgeDeliveryNoteDto {
  @IsString()
  @MaxLength(120)
  receivedBy!: string;

  @IsOptional()
  @IsDateString()
  receivedDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  signatureUrl?: string;
}

export class DisputeDeliveryNoteDto {
  @IsString()
  @MaxLength(2000)
  reason!: string;
}
