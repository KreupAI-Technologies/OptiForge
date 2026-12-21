import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PositionSource } from '../entities/vehicle-position.entity';

/** One GPS fix. Range checks run per point in the service so one bad fix
 * does not reject the whole batch. */
export class PositionPointDto {
  @ApiProperty({ example: 13.0827 })
  @IsNumber()
  latitude: number;

  @ApiProperty({ example: 80.2707 })
  @IsNumber()
  longitude: number;

  @ApiPropertyOptional({ description: 'km/h' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  speed?: number;

  @ApiPropertyOptional({ description: 'Degrees clockwise from north' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(360)
  heading?: number;

  @ApiPropertyOptional({ description: 'Metres' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  accuracy?: number;

  @ApiProperty({ description: 'When the fix was taken (ISO 8601)' })
  @IsISO8601()
  recordedAt: string;
}

export class IngestPositionsDto {
  @ApiProperty()
  @IsUUID()
  vehicleId: string;

  @ApiPropertyOptional({ description: "Defaults to the vehicle's trip in progress" })
  @IsOptional()
  @IsUUID()
  tripId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  shipmentId?: string;

  @ApiPropertyOptional({ enum: PositionSource })
  @IsOptional()
  @IsEnum(PositionSource)
  source?: PositionSource;

  @ApiProperty({ type: [PositionPointDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => PositionPointDto)
  points: PositionPointDto[];
}

export class ReportExceptionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  shipmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  tripId?: string;

  @ApiProperty({ example: 'Damage' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  exceptionType: string;

  @ApiPropertyOptional({ enum: ['Info', 'Warning', 'Error', 'Critical'] })
  @IsOptional()
  @IsString()
  severity?: 'Info' | 'Warning' | 'Error' | 'Critical';

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  description: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  locationName?: string;
}

export class ExceptionNoteDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}

export class ResolveExceptionDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  resolution: string;
}

export class EscalateExceptionDto {
  @ApiProperty({ description: 'Person or team the exception goes to' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  escalatedTo: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}

/** What arrived of one shipment line, as counted at the site. */
export class PodLineDto {
  @ApiProperty({ description: 'Shipment item id' })
  @IsString()
  @IsNotEmpty()
  shipmentItemId: string;

  @ApiProperty({ description: 'Quantity received in good condition' })
  @IsNumber()
  @Min(0)
  deliveredQuantity: number;

  @ApiPropertyOptional({ description: 'Quantity received damaged' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  damagedQuantity?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class ProofOfDeliveryDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  receivedByName: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  receivedByDesignation?: string;

  @ApiPropertyOptional({ description: 'Attachment id of the signature image' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  signatureAttachmentId?: string;

  @ApiPropertyOptional({ type: [String], description: 'Attachment ids of delivery photos' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  photoAttachmentIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  remarks?: string;

  @ApiPropertyOptional({
    type: [PodLineDto],
    description: 'Per-line count; a short or damaged line makes the delivery partial',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => PodLineDto)
  lines?: PodLineDto[];
}
