import { IsNumber, Min } from 'class-validator';

/** Baseline (before) and current (after) spend of a savings initiative. */
export class SetSavingsBaselineDto {
  @IsNumber()
  @Min(0)
  baselineCost!: number;

  @IsNumber()
  @Min(0)
  currentCost!: number;
}
