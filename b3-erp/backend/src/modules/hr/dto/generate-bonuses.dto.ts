import { IsIn, IsNotEmpty, IsOptional, IsString, Matches } from 'class-validator';

/** Periods within a financial year a bonus can be generated for. */
export const BONUS_QUARTERS = ['Q1', 'Q2', 'Q3', 'Q4'];
export const BONUS_MONTHS = [
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
  'Jan',
  'Feb',
  'Mar',
];

export class GenerateBonusesDto {
  @IsString()
  @IsNotEmpty()
  bonusTypeId: string;

  @Matches(/^\d{4}-\d{2}$/, { message: 'financialYear looks like 2025-26' })
  financialYear: string;

  /** A quarter (Q1-Q4) for quarterly schemes, a month (Apr-Mar) for monthly ones. */
  @IsOptional()
  @IsIn([...BONUS_QUARTERS, ...BONUS_MONTHS])
  period?: string;
}
