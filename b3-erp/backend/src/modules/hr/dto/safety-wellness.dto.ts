import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const CHECKUP_TYPES = [
  'Pre-employment',
  'Annual',
  'Periodic (exposure)',
  'Return to work',
  'Vision',
  'Audiometry',
  'Lung function',
];
export const FITNESS = ['Fit', 'Fit with restrictions', 'Temporarily unfit', 'Unfit'];
export const PROGRAM_CATEGORIES = [
  'Physical fitness',
  'Mental health',
  'Nutrition',
  'Smoking cessation',
  'Ergonomics',
  'Health screening',
  'Other',
];
export const EXPOSURE_TYPES = [
  'Noise',
  'Dust',
  'Fumes',
  'Chemical vapour',
  'Heat',
  'Vibration',
  'Radiation',
  'Lighting',
];

export class ScheduleCheckupDto {
  @IsString() @IsNotEmpty() @MaxLength(200) employeeName: string;
  @IsOptional() @IsString() @MaxLength(100) employeeId?: string;
  @IsOptional() @IsString() @MaxLength(100) department?: string;
  @IsIn(CHECKUP_TYPES) category: string;
  @IsDateString() scheduledDate: string;
  @IsString() @IsNotEmpty() @MaxLength(200) provider: string;
}

export class RecordCheckupDto {
  @IsOptional() @IsDateString() completedDate?: string;
  @IsIn(FITNESS) result: string;
  @IsOptional() @IsString() @MaxLength(1000) restrictions?: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(60) nextDueMonths: number;
}

export class ReasonDto {
  @IsString() @IsNotEmpty() @MaxLength(500) reason: string;
}

export class ProgramDto {
  @IsString() @IsNotEmpty() @MaxLength(200) title: string;
  @IsIn(PROGRAM_CATEGORIES) category: string;
  @IsDateString() scheduledDate: string;
  @IsDateString() endDate: string;
  @IsOptional() @IsString() @MaxLength(200) provider?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) capacity?: number;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
}

export class EnrollDto {
  @IsOptional() @IsString() @MaxLength(200) employeeName?: string;
}

export class ExposureDto {
  @IsIn(EXPOSURE_TYPES) exposureType: string;
  @IsString() @IsNotEmpty() @MaxLength(200) title: string;
  @IsOptional() @IsString() @MaxLength(100) department?: string;
  @Type(() => Number) @IsNumber() @Min(0) value: number;
  @Type(() => Number) @IsNumber() @Min(0) limit: number;
  @IsString() @IsNotEmpty() @MaxLength(20) unit: string;
  @IsOptional() @IsDateString() measuredOn?: string;
  @IsOptional() @IsString() @MaxLength(200) provider?: string;
}

export class ResolveDto {
  @IsString() @IsNotEmpty() @MaxLength(1000) action: string;
}

export class ErgoAssessmentDto {
  @IsString() @IsNotEmpty() @MaxLength(200) employeeName: string;
  @IsOptional() @IsString() @MaxLength(100) department?: string;
  @IsString() @IsNotEmpty() @MaxLength(200) title: string;
  @IsDateString() scheduledDate: string;
  @IsString() @IsNotEmpty() @MaxLength(200) provider: string;
}

export class ErgoResultDto {
  @Type(() => Number) @IsInt() @Min(0) @Max(100) score: number;
  @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) recommendations: string[];
}

export class NoteDto {
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}
