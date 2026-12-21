import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export const DRILL_TYPES = [
  'Fire evacuation',
  'Chemical spill',
  'Gas leak',
  'Earthquake',
  'Medical emergency',
  'Bomb threat',
  'Power failure',
  'Other',
];
export const DRILL_RATINGS = [
  'Exceeds Expectations',
  'Satisfactory',
  'Needs Improvement',
  'Unsatisfactory',
];
export const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];

export class ScheduleDrillDto {
  @IsIn(DRILL_TYPES) drillType: string;
  @IsString() @IsNotEmpty() @MaxLength(200) location: string;
  @IsOptional() @IsString() @MaxLength(100) department?: string;
  @IsDateString() scheduledDate: string;
  @IsOptional() @Matches(/^\d{2}:\d{2}$/) startTime?: string;
  @IsString() @IsNotEmpty() @MaxLength(200) coordinator: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) expectedParticipants?: number;
  @IsOptional() @IsString() planId?: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
}

export class ObservationDto {
  @IsString() @IsNotEmpty() @MaxLength(500) text: string;
  @IsIn(PRIORITIES) priority: string;
  @IsOptional() @IsString() @MaxLength(200) owner?: string;
}

export class CompleteDrillDto {
  @IsOptional() @IsDateString() conductedDate?: string;
  @Type(() => Number) @IsInt() @Min(0) participants: number;
  @Type(() => Number) @IsInt() @Min(1) @Max(600) evacuationMinutes: number;
  @IsIn(DRILL_RATINGS) rating: string;
  @IsOptional() @IsString() @MaxLength(2000) remarks?: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ObservationDto)
  observations?: ObservationDto[];
}

export class ReasonDto {
  @IsString() @IsNotEmpty() @MaxLength(500) reason: string;
}

export class NoteDto {
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class ContactDto {
  @IsIn(['internal', 'external']) kind: string;
  @IsString() @IsNotEmpty() @MaxLength(200) contactName: string;
  @IsString() @IsNotEmpty() @MaxLength(100) role: string;
  @IsOptional() @IsString() @MaxLength(100) department?: string;
  @IsString()
  @Matches(/^[+0-9 ()-]{3,20}$/, { message: 'phone must be digits, spaces, +, - or brackets' })
  phone: string;
  @IsOptional() @IsString() @Matches(/^[+0-9 ()-]{0,20}$/) altPhone?: string;
  @IsOptional() @IsString() @MaxLength(10) ext?: string;
  @IsOptional() @IsBoolean() available24x7?: boolean;
  @IsOptional() @IsIn(['On duty', 'Off duty', 'On leave']) availability?: string;
}

export class PlanDto {
  @IsString() @IsNotEmpty() @MaxLength(200) name: string;
  @IsIn(DRILL_TYPES) scenario: string;
  @IsIn(PRIORITIES) priority: string;
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  coordinators: string[];
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  steps: string[];
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(36) reviewEveryMonths?: number;
  @IsOptional() @IsString() @MaxLength(200) assemblyPoint?: string;
}

export class ReviewPlanDto {
  @IsString() @IsNotEmpty() @MaxLength(1000) note: string;
}
