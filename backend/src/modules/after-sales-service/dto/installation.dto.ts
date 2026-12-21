import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { INSTALL_STEPS } from '../entities/installation-record.entity';
import { FSJ_TIME_SLOTS } from '../entities/field-service-job.entity';

export class InstallationItemDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  productName: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  productCode?: string;

  @IsInt()
  @Min(1)
  @Max(999)
  quantity: number;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  serialNumber?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(240)
  warrantyMonths?: number;
}

class InstallationFields {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  customerContact?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  customerPhone?: string;

  @IsOptional()
  @IsEmail()
  customerEmail?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  state?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  pincode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  siteContactPerson?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  siteContactPhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  salesOrderNumber?: string;

  @IsOptional()
  @IsDateString()
  requestedDate?: string;

  /** Minutes. */
  @IsOptional()
  @IsInt()
  @Min(15)
  @Max(7 * 24 * 60)
  estimatedDuration?: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  remarks?: string;
}

export class CreateInstallationDto extends InstallationFields {
  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  customerName?: string;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  installationAddress: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => InstallationItemDto)
  equipmentItems: InstallationItemDto[];
}

export class UpdateInstallationDto extends InstallationFields {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  installationAddress?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => InstallationItemDto)
  equipmentItems?: InstallationItemDto[];
}

export class SiteSurveyDto {
  /** e.g. { electrical: true, water: false } (keys from SITE_CHECKS). */
  @IsObject()
  checks: Record<string, boolean>;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class ScheduleInstallationDto {
  @IsDateString()
  scheduledDate: string;

  @IsIn(FSJ_TIME_SLOTS as unknown as string[])
  scheduledTimeSlot: string;

  @IsString()
  leadTechnicianId: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  technicianIds?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(120)
  assignedTeam?: string;

  /** Schedule although the site survey is missing or not ready; requires a note. */
  @IsOptional()
  @IsBoolean()
  overrideReadiness?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class InstallationProgressDto {
  @IsArray()
  @IsIn(INSTALL_STEPS as unknown as string[], { each: true })
  stepsDone: string[];

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  installationNotes?: string;

  @IsOptional()
  @IsBoolean()
  hasIssues?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  issueDescription?: string;
}

export class SerialEntryDto {
  @IsInt()
  @Min(0)
  index: number;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  serialNumber: string;
}

export class CompleteInstallationDto {
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SerialEntryDto)
  serials?: SerialEntryDto[];

  @IsString()
  @MinLength(5)
  @MaxLength(8000)
  installationReport: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  configurationDone?: string;
}

export class HandoverInstallationDto {
  /** Name of the customer representative signing off. */
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  signedOffBy: string;

  @IsBoolean()
  trainingProvided: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  customerRating?: number;

  /** Register a warranty for every installed unit that has a serial number. */
  @IsOptional()
  @IsBoolean()
  registerWarranties?: boolean;

  /** Months used for units that carry no warranty term of their own. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(240)
  defaultWarrantyMonths?: number;
}

export class CancelInstallationDto {
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason: string;
}
