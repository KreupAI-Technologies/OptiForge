import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { RECOMMENDATIONS, REVIEW_TYPES } from './probation-view';

export class ScheduleReviewDto {
  @IsIn(REVIEW_TYPES as unknown as string[])
  reviewType!: string;

  @IsDateString()
  scheduledDate!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  reviewer?: string;
}

export class RescheduleReviewDto {
  @IsDateString()
  scheduledDate!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}

export class CompleteReviewDto {
  @IsInt()
  @Min(1)
  @Max(5)
  performanceRating!: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  areasStrength?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  areasImprovement?: string[];

  @IsIn(RECOMMENDATIONS as unknown as string[])
  recommendation!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comments?: string;
}

export class RequestFeedbackDto {
  @IsUUID()
  employeeId!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(200)
  feedbackFrom!: string;

  @IsIn(['manager', 'peer', 'self'])
  feedbackType!: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  message?: string;
}

export class FeedbackRatingsDto {
  @IsInt() @Min(1) @Max(5) technicalSkills!: number;
  @IsInt() @Min(1) @Max(5) communication!: number;
  @IsInt() @Min(1) @Max(5) teamwork!: number;
  @IsInt() @Min(1) @Max(5) initiative!: number;
  @IsInt() @Min(1) @Max(5) attendance!: number;
}

export class SubmitFeedbackDto {
  @ValidateNested()
  @Type(() => FeedbackRatingsDto)
  categories!: FeedbackRatingsDto;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  strengths?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  improvements?: string;

  @IsIn(RECOMMENDATIONS as unknown as string[])
  recommendation!: string;
}

export class RecommendDto {
  @IsIn(RECOMMENDATIONS as unknown as string[])
  recommendation!: string;

  /** Months to extend by, for an extension. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(6)
  extendMonths?: number;

  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  remarks!: string;
}

export class ApproveConfirmationDto {
  /** Confirmation date for a confirmation (defaults to today). */
  @IsOptional()
  @IsDateString()
  effectiveDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  remarks?: string;
}

export class RejectConfirmationDto {
  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  reason!: string;
}
