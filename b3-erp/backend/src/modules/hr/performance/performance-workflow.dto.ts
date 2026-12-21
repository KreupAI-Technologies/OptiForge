import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class LaunchCycleDto {
  /** Employees to review; all active employees when omitted. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5000)
  @IsUUID('all', { each: true })
  employeeIds?: string[];
}

export class SelfAssessmentDto {
  @IsNumber()
  @Min(1)
  @Max(5)
  rating!: number;

  @IsString()
  @MaxLength(5000)
  comments!: string;

  @IsOptional()
  @IsString()
  achievements?: string;
}

export class ManagerReviewDto {
  @IsNumber()
  @Min(1)
  @Max(5)
  rating!: number;

  @IsString()
  @MaxLength(5000)
  comments!: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  strengths?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  areasOfImprovement?: string[];

  @IsOptional()
  @IsBoolean()
  promotionRecommended?: boolean;
}

export class FinalizeReviewDto {
  /** HR calibration; the weighted self/manager rating is used when omitted. */
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(5)
  calibratedRating?: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class AcknowledgeDto {
  @IsOptional()
  @IsString()
  remarks?: string;
}

export class GoalProgressDto {
  @IsInt()
  @Min(0)
  @Max(100)
  progress!: number;

  @IsOptional()
  @IsString()
  note?: string;
}

export class ReasonDto {
  @IsString()
  @MaxLength(2000)
  reason!: string;
}

/** A colleague's feedback on an open review: four 1-5 ratings and comments. */
export class PeerFeedbackDto {
  @IsInt() @Min(1) @Max(5) teamwork!: number;
  @IsInt() @Min(1) @Max(5) technical!: number;
  @IsInt() @Min(1) @Max(5) communication!: number;
  @IsInt() @Min(1) @Max(5) reliability!: number;

  @IsString()
  @MaxLength(5000)
  comments!: string;
}
