import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export const POLICY_CATEGORIES = [
  'Operational Safety',
  'Emergency Response',
  'Health & Wellness',
  'Compliance',
  'Environmental',
  'Other',
];
export const TRAINING_CATEGORIES = [
  'Induction',
  'Fire safety',
  'First aid',
  'Machine safety',
  'Electrical',
  'Chemical handling',
  'Working at height',
  'Forklift',
  'Other',
];

export class PolicyDto {
  @IsString() @IsNotEmpty() @MaxLength(200) title: string;
  @IsIn(POLICY_CATEGORIES) category: string;
  @IsString() @IsNotEmpty() @MaxLength(200) owner: string;
  @IsOptional() @IsString() @MaxLength(5000) description?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(36) reviewEveryMonths?: number;
}

export class ReviseDto {
  @IsString() @IsNotEmpty() @MaxLength(1000) changeNote: string;
}

export class ReasonDto {
  @IsString() @IsNotEmpty() @MaxLength(500) reason: string;
}

export class NoteDto {
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class ScheduleTrainingDto {
  @IsString() @IsNotEmpty() @MaxLength(200) title: string;
  @IsIn(TRAINING_CATEGORIES) category: string;
  @IsString() @IsNotEmpty() @MaxLength(200) memberName: string;
  @IsOptional() @IsString() @MaxLength(100) department?: string;
  @IsString() @IsNotEmpty() @MaxLength(200) trainer: string;
  @IsDateString() scheduledDate: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(120) validityMonths?: number;
  @IsOptional() @IsString() @MaxLength(50) duration?: string;
}

export class CompleteTrainingDto {
  @IsOptional() @IsDateString() completedDate?: string;
  @IsBoolean() passed: boolean;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(100) score?: number;
  @IsOptional() @IsString() @MaxLength(100) certificateNo?: string;
}

export class MemberDto {
  @IsString() @IsNotEmpty() @MaxLength(200) memberName: string;
  @IsIn([
    'Chairperson',
    'Secretary',
    'Management representative',
    'Worker representative',
    'Safety officer',
    'Medical officer',
    'Member',
  ])
  role: string;
  @IsOptional() @IsString() @MaxLength(100) department?: string;
  @IsDateString() termEnds: string;
}

export class MeetingDto {
  @IsString() @IsNotEmpty() @MaxLength(200) title: string;
  @IsDateString() scheduledDate: string;
  @IsOptional() @Matches(/^\d{2}:\d{2}$/) time?: string;
  @IsOptional() @IsString() @MaxLength(100) room?: string;
  @IsOptional() @IsString() @MaxLength(2000) agenda?: string;
}

export class MeetingActionDto {
  @IsString() @IsNotEmpty() @MaxLength(300) title: string;
  @IsString() @IsNotEmpty() @MaxLength(200) owner: string;
  @IsDateString() due: string;
  @IsIn(['Low', 'Medium', 'High', 'Critical']) priority: string;
}

export class MinutesDto {
  @IsString() @IsNotEmpty() @MaxLength(5000) minutes: string;
  @IsArray() @ArrayMaxSize(50) @IsString({ each: true }) attendees: string[];
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => MeetingActionDto)
  actions?: MeetingActionDto[];
}
