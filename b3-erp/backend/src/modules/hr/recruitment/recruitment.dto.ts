import { PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEmail,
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
import { INTERVIEW_RECOMMENDATIONS, InterviewRecommendation } from './recruitment.entity';

const EMPLOYMENT_TYPES = [
  'Full Time',
  'Part Time',
  'Contract',
  'Intern',
  'Consultant',
  'Temporary',
];

export class CreateRequisitionDto {
  @IsString() @IsNotEmpty() @MaxLength(200) title!: string;
  @IsOptional() @IsString() departmentId?: string;
  @IsOptional() @IsString() @MaxLength(120) departmentName?: string;
  @IsOptional() @IsString() designationId?: string;
  @IsOptional() @IsString() @MaxLength(120) designationName?: string;
  @IsOptional() @IsIn(EMPLOYMENT_TYPES) employmentType?: string;
  @IsOptional() @IsString() @MaxLength(120) location?: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(500) openings!: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) minSalary?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) maxSalary?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(60) minExperienceYears?: number;
  @IsOptional() @IsString() @MaxLength(8000) description?: string;
  @IsOptional() @IsString() @MaxLength(8000) requirements?: string;
  @IsOptional() @IsIn(['Low', 'Medium', 'High', 'Urgent']) priority?: string;
  @IsOptional() @IsDateString() targetDate?: string;
  @IsOptional() @IsString() @MaxLength(120) hiringManager?: string;
}

export class UpdateRequisitionDto extends PartialType(CreateRequisitionDto) {}

export class ReasonDto {
  @IsString() @IsNotEmpty() @MaxLength(2000) reason!: string;
}

export class OptionalReasonDto {
  @IsOptional() @IsString() @MaxLength(2000) reason?: string;
}

export class CreateCandidateDto {
  @IsString() @IsNotEmpty() requisitionId!: string;
  // Limits match the Employee columns these are copied into on hire.
  @IsString() @IsNotEmpty() @MaxLength(50) firstName!: string;
  @IsString() @IsNotEmpty() @MaxLength(50) lastName!: string;
  @IsEmail() @MaxLength(100) email!: string;
  @IsOptional() @IsString() @MaxLength(20) phone?: string;
  @IsOptional()
  @IsIn(['Direct', 'Referral', 'Job Portal', 'LinkedIn', 'Agency', 'Campus', 'Walk-in', 'Other'])
  source?: string;
  @IsOptional() @IsString() @MaxLength(120) referredBy?: string;
  @IsOptional() @IsString() @MaxLength(120) currentCompany?: string;
  @IsOptional() @IsString() @MaxLength(120) currentDesignation?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(60) experienceYears?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) currentSalary?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) expectedSalary?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(365) noticePeriodDays?: number;
  @IsOptional() @IsString() @MaxLength(120) location?: string;
  @IsOptional() @IsString() @MaxLength(2000) skills?: string;
  @IsOptional() @IsString() resumeAttachmentId?: string;
  @IsOptional() @IsString() @MaxLength(500) resumeUrl?: string;
  @IsOptional() @IsString() @MaxLength(4000) notes?: string;
}

export class UpdateCandidateDto extends PartialType(CreateCandidateDto) {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(5) rating?: number;
}

export class MoveCandidateDto {
  @IsIn(['Screening', 'Interview']) stage!: 'Screening' | 'Interview';
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}

export class ScheduleInterviewDto {
  @IsOptional() @IsString() @MaxLength(60) interviewType?: string;
  @IsDateString() scheduledAt!: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(15) @Max(480) durationMinutes?: number;
  @IsOptional() @IsIn(['In Person', 'Video', 'Phone']) mode?: string;
  @IsOptional() @IsString() @MaxLength(200) location?: string;
  @IsString() @IsNotEmpty() @MaxLength(120) interviewer!: string;
}

export class RescheduleInterviewDto {
  @IsDateString() scheduledAt!: string;
  @IsOptional() @IsString() @MaxLength(120) interviewer?: string;
  @IsOptional() @IsString() @MaxLength(200) location?: string;
}

export class InterviewFeedbackDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(5) rating!: number;
  @IsIn(INTERVIEW_RECOMMENDATIONS as unknown as string[]) recommendation!: InterviewRecommendation;
  @IsString() @IsNotEmpty() @MaxLength(8000) feedback!: string;
}

export class InterviewOutcomeDto {
  @IsIn(['Cancelled', 'No Show']) status!: 'Cancelled' | 'No Show';
}

export class CreateOfferDto {
  @IsOptional() @IsString() @MaxLength(200) positionTitle?: string;
  @IsOptional() @IsString() departmentId?: string;
  @IsOptional() @IsString() designationId?: string;
  @IsOptional() @IsIn(EMPLOYMENT_TYPES) employmentType?: string;
  @Type(() => Number) @IsNumber() @Min(1) annualCtc!: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) joiningBonus?: number;
  @IsDateString() joiningDate!: string;
  @IsDateString() expiryDate!: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(24) probationMonths?: number;
  @IsOptional() @IsString() @MaxLength(120) workLocation?: string;
  @IsOptional() @IsString() @MaxLength(8000) terms?: string;
}

export class UpdateOfferDto extends PartialType(CreateOfferDto) {}

export class HireCandidateDto {
  @IsOptional() @IsString() @MaxLength(50) employeeCode?: string;
  @IsOptional() @IsDateString() joiningDate?: string;
  @IsOptional() @IsDateString() dateOfBirth?: string;
  @IsOptional() @IsIn(['Male', 'Female', 'Other']) gender?: string;
  @IsOptional() @IsString() @MaxLength(500) currentAddress?: string;
  @IsOptional() @IsString() @MaxLength(120) reportingManagerName?: string;
}
