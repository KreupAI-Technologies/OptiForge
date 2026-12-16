import { Type } from 'class-transformer';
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
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { FSJ_PRIORITIES, FSJ_TYPES } from '../entities/field-service-job.entity';
import { TECH_AVAILABILITY } from '../entities/technician.entity';

const LAT_LNG = /^-?\d{1,2}(\.\d+)?,\s*-?\d{1,3}(\.\d+)?$/;

export class CreateFieldJobDto {
  /** Raise the visit for a service request: customer, site and product come from it. */
  @IsOptional()
  @IsString()
  serviceRequestId?: string;

  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  customerName?: string;

  @IsOptional()
  @IsIn(FSJ_TYPES as unknown as string[])
  jobType?: string;

  @IsOptional()
  @IsIn(FSJ_PRIORITIES as unknown as string[])
  priority?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  serviceAddress?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  city?: string;

  @IsOptional()
  @Matches(LAT_LNG, { message: 'gpsCoordinates must be "lat,lng"' })
  gpsCoordinates?: string;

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
  @MaxLength(200)
  productName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  serialNumber?: string;

  @IsDateString()
  scheduledDate: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  scheduledTimeSlot?: string;

  /** Minutes. */
  @IsOptional()
  @IsInt()
  @Min(15)
  @Max(24 * 60)
  estimatedDuration?: number;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  workDescription?: string;

  @IsOptional()
  @IsBoolean()
  isBillable?: boolean;

  /** Assign straight away. */
  @IsOptional()
  @IsString()
  technicianId?: string;
}

export class UpdateFieldJobDto {
  @IsOptional()
  @IsIn(FSJ_TYPES as unknown as string[])
  jobType?: string;

  @IsOptional()
  @IsIn(FSJ_PRIORITIES as unknown as string[])
  priority?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  serviceAddress?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  city?: string;

  @IsOptional()
  @Matches(LAT_LNG, { message: 'gpsCoordinates must be "lat,lng"' })
  gpsCoordinates?: string;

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
  @MaxLength(200)
  productName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  serialNumber?: string;

  @IsOptional()
  @IsInt()
  @Min(15)
  @Max(24 * 60)
  estimatedDuration?: number;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  workDescription?: string;

  @IsOptional()
  @IsBoolean()
  isBillable?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  remarks?: string;
}

export class AssignFieldJobDto {
  @IsString()
  technicianId: string;

  /** Book even though the technician is at their daily limit. */
  @IsOptional()
  @IsBoolean()
  overrideCapacity?: boolean;
}

export class RescheduleFieldJobDto {
  @IsDateString()
  scheduledDate: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  scheduledTimeSlot?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class FieldJobNoteDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}

export class CancelFieldJobDto {
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  reason: string;
}

export class FieldJobPartDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  partNumber?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  description: string;

  @IsNumber()
  @Min(0.01)
  quantity: number;

  @IsNumber()
  @Min(0)
  unitPrice: number;
}

export class CompleteFieldJobDto {
  @IsString()
  @MinLength(3)
  @MaxLength(4000)
  workPerformed: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FieldJobPartDto)
  partsUsed?: FieldJobPartDto[];

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  laborHours?: number;

  /** Per hour; labour cost = hours x rate. */
  @IsOptional()
  @IsNumber()
  @Min(0)
  laborRate?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  travelCost?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  otherCharges?: number;

  /** Name of the person who signed off on site. */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  customerSignature?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  customerRating?: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  customerFeedback?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  completionNotes?: string;

  /** Another visit is needed; the linked service request stays open. */
  @IsOptional()
  @IsBoolean()
  followUpRequired?: boolean;
}

export class TechnicianDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  technicianName: string;

  @IsString()
  @MinLength(3)
  @MaxLength(40)
  phone: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  employeeId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  skills?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  productExpertise?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  certifications?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  serviceAreas?: string[];

  /** "lat,lng" where the technician starts the day. */
  @IsOptional()
  @Matches(LAT_LNG, { message: 'baseLocation must be "lat,lng"' })
  baseLocation?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(60)
  experienceYears?: number;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  vehicleNumber?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  maxJobsPerDay?: number;
}

export class TechnicianStatusDto {
  @IsIn(TECH_AVAILABILITY as unknown as string[])
  availabilityStatus: string;

  @IsOptional()
  @Matches(LAT_LNG, { message: 'currentLocation must be "lat,lng"' })
  currentLocation?: string;
}

export class OptimizeRouteDto {
  @IsString()
  technicianId: string;

  @IsDateString()
  date: string;
}
