import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export const MAINTENANCE_TYPES = ['Preventive', 'Corrective', 'Predictive', 'Emergency'];
export const MAINTENANCE_PRIORITIES = ['Critical', 'High', 'Medium', 'Low'];
export const MAINTENANCE_FREQUENCIES = [
  'Weekly',
  'Monthly',
  'Quarterly',
  'Semi-Annual',
  'Annual',
  'One-time',
];
export const MOVEMENT_TYPES = [
  'Transfer',
  'Assignment',
  'Return',
  'Maintenance',
  'Storage',
  'Disposal',
];

export class ScheduleMaintenanceDto {
  @IsUUID()
  assetId!: string;

  @IsOptional()
  @IsIn(MAINTENANCE_TYPES)
  maintenanceType?: string;

  @IsOptional()
  @IsIn(MAINTENANCE_PRIORITIES)
  priority?: string;

  @IsOptional()
  @IsIn(MAINTENANCE_FREQUENCIES)
  frequency?: string;

  @IsDateString()
  dueDate!: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  estimatedDuration?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  estimatedCost?: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  technician?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  team?: string;

  @IsOptional()
  @IsEmail()
  contactEmail?: string;
}

export class UpdateMaintenanceDto {
  @IsOptional()
  @IsIn(MAINTENANCE_TYPES)
  maintenanceType?: string;

  @IsOptional()
  @IsIn(MAINTENANCE_PRIORITIES)
  priority?: string;

  @IsOptional()
  @IsIn(MAINTENANCE_FREQUENCIES)
  frequency?: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  estimatedDuration?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  estimatedCost?: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  technician?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  team?: string;

  @IsOptional()
  @IsEmail()
  contactEmail?: string;
}

export class CompleteMaintenanceDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  actualCost?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  downtimeMinutes?: number;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  notes?: string;
}

export class ReasonDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  reason?: string;
}

export class AssetPlaceDto {
  @IsOptional() @IsString() @MaxLength(120) location?: string;
  @IsOptional() @IsString() @MaxLength(120) building?: string;
  @IsOptional() @IsString() @MaxLength(60) floor?: string;
  @IsOptional() @IsString() @MaxLength(60) room?: string;
  @IsOptional() @IsString() @MaxLength(120) person?: string;
  @IsOptional() @IsString() @MaxLength(120) department?: string;
  @IsOptional() @IsEmail() email?: string;
}

export class CreateMovementDto {
  @IsUUID()
  assetId!: string;

  @IsIn(MOVEMENT_TYPES)
  movementType!: string;

  @ValidateNested()
  @Type(() => AssetPlaceDto)
  toPlace!: AssetPlaceDto;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  requestedBy?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  requestedByDepartment?: string;

  @IsOptional()
  @IsDateString()
  scheduledDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  notes?: string;
}

export class RetireAssetDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  reason?: string;

  /** Retired keeps the record in storage; Disposed means it has left the company. */
  @IsOptional()
  @IsIn(['Retired', 'Disposed'])
  status?: string;
}

export class RenewSoftwareDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  months!: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  costPerLicense?: number;
}

export class SetLicensesDto {
  @Type(() => Number)
  @IsInt()
  @Min(0)
  total!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  used!: number;
}
