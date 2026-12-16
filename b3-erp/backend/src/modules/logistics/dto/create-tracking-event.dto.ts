import {
  IsString,
  IsEnum,
  IsOptional,
  IsNumber,
  IsNotEmpty,
  MaxLength,
  IsISO8601,
  IsBoolean,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  TrackingEventType,
  EventSeverity,
} from '../entities/tracking-event.entity';

export class CreateTrackingEventDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  eventNumber: string;

  @ApiProperty({ enum: TrackingEventType })
  @IsEnum(TrackingEventType)
  eventType: TrackingEventType;

  @ApiProperty({ enum: EventSeverity })
  @IsEnum(EventSeverity)
  @IsOptional()
  severity?: EventSeverity;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  shipmentId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  tripId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  locationName?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  locationAddress?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  city?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  state?: string;

  @ApiPropertyOptional()
  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  latitude?: number;

  @ApiPropertyOptional()
  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  longitude?: number;

  @ApiProperty()
  @IsISO8601()
  eventTimestamp: Date;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  description: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  additionalDetails?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  vehicleId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  driverId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  notes?: string;

  // Exceptions (delay, damage, accident...) reported against a shipment and
  // resolved by the logistics desk.
  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  isException?: boolean;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(100)
  exceptionType?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  exceptionReason?: string;

  @ApiPropertyOptional()
  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  delayMinutes?: number;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  status?: string;

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  isResolved?: boolean;

  @ApiPropertyOptional()
  @IsISO8601()
  @IsOptional()
  resolvedAt?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  resolutionAction?: string;
}
