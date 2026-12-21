import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { SR_CHANNELS, SR_PRIORITIES, SR_TYPES } from '../entities/service-request-record.entity';

export class CreateServiceRequestDto {
  @IsOptional()
  @IsString()
  customerId?: string;

  /** Required when no CRM customer is picked (walk-in, unknown caller). */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  customerName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  contactPerson?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  contactPhone?: string;

  @IsOptional()
  @IsEmail()
  contactEmail?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  serviceAddress?: string;

  @IsOptional()
  @IsIn(SR_PRIORITIES as unknown as string[])
  priority?: (typeof SR_PRIORITIES)[number];

  @IsOptional()
  @IsIn(SR_TYPES as unknown as string[])
  serviceType?: string;

  @IsOptional()
  @IsIn(SR_CHANNELS as unknown as string[])
  channel?: string;

  @IsString()
  @MinLength(3)
  @MaxLength(200)
  subject!: string;

  @IsOptional()
  @IsString()
  @MaxLength(8000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  issueCategory?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  productName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  serialNumber?: string;

  @IsOptional()
  @IsDateString()
  preferredServiceDate?: string;

  @IsOptional()
  @IsString()
  warrantyId?: string;

  @IsOptional()
  @IsString()
  contractId?: string;

  @IsOptional()
  @IsBoolean()
  billable?: boolean;
}

export class AssignServiceRequestDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  technician!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  technicianId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  team?: string;

  @IsOptional()
  @IsDateString()
  scheduledDate?: string;
}

export class ServiceRequestNoteDto {
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  note?: string;
}

export class RequiredNoteDto {
  @IsString()
  @MinLength(3)
  @MaxLength(4000)
  note!: string;
}

export class PartUsedDto {
  @IsOptional()
  @IsString()
  partNumber?: string;

  @IsString()
  @MinLength(1)
  description!: string;

  @IsNumber()
  @Min(0)
  quantity!: number;
}

export class ResolveServiceRequestDto {
  @IsString()
  @MinLength(3)
  @MaxLength(8000)
  resolution!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  rootCause?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(999)
  laborHours?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PartUsedDto)
  partsUsed?: PartUsedDto[];
}

export class CloseServiceRequestDto {
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  closureNotes?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  customerRating?: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  customerFeedback?: string;
}

export class EscalateServiceRequestDto {
  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  reason!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  escalateTo?: string;
}
