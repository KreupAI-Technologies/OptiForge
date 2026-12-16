import { IsIn, IsNotEmpty, IsOptional, IsString, Matches } from 'class-validator';

export class GenerateBonusesDto {
  @IsString()
  @IsNotEmpty()
  bonusTypeId: string;

  @Matches(/^\d{4}-\d{2}$/, { message: 'financialYear looks like 2025-26' })
  financialYear: string;

  @IsOptional()
  @IsIn(['Q1', 'Q2', 'Q3', 'Q4'])
  period?: string;
}
