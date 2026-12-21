import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class ProgressReviewDto {
  @IsString()
  @IsOptional()
  notes?: string;
}

export class ProgressKpiDto {
  @IsString()
  @IsOptional()
  projectId?: string;

  @IsInt()
  @Min(0)
  @Max(100)
  targetProgress: number;

  @IsInt()
  @Min(0)
  @Max(100)
  taskCompletion: number;

  @IsInt()
  @Min(0)
  @Max(100)
  budgetVariance: number;
}
