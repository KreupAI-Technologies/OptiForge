import {
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export const TARGET_TYPES = ['team', 'individual', 'category', 'regional'] as const;

export class CreateSalesTargetDto {
  @IsString()
  @MaxLength(150)
  name: string;

  /** team: all booked orders; individual: the sales person's; category: lines of a price-list category; regional: orders shipped to a region. */
  @IsIn(TARGET_TYPES as unknown as string[])
  type: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  period?: string;

  @IsNumber()
  @Min(1)
  target: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  assignedTo?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  category?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  region?: string;

  @IsDateString()
  startDate: string;

  @IsDateString()
  endDate: string;
}

export class UpdateSalesTargetDto {
  @IsOptional()
  @IsString()
  @MaxLength(150)
  name?: string;

  @IsOptional()
  @IsIn(TARGET_TYPES as unknown as string[])
  type?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  period?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  target?: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  assignedTo?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  category?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  region?: string;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;
}
