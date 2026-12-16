import { IsBoolean, IsIn, IsInt, IsNumber, IsOptional, Max, Min } from 'class-validator';

export const LEARNING_MODES = ['continuous', 'scheduled', 'manual'] as const;

export class UpdateProcurementAutomationSettingsDto {
  @IsOptional()
  @IsInt()
  @Min(50)
  @Max(100)
  confidenceThreshold?: number;

  @IsOptional()
  @IsIn(LEARNING_MODES)
  learningMode?: (typeof LEARNING_MODES)[number];

  @IsOptional()
  @IsBoolean()
  anomalyDetection?: boolean;

  @IsOptional()
  @IsBoolean()
  autoApproveUnderThreshold?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  autoApproveThreshold?: number;

  @IsOptional()
  @IsBoolean()
  supplierMatching?: boolean;

  @IsOptional()
  @IsBoolean()
  predictiveOrdering?: boolean;

  @IsOptional()
  @IsBoolean()
  contractRenewals?: boolean;
}
