import {
  IsDateString,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class SubmitBidDto {
  /** Unit price bid per RFP item id. */
  @IsObject()
  prices!: Record<string, number>;

  @IsOptional()
  @IsNumber()
  @Min(1)
  validityDays?: number;

  @IsOptional()
  @IsDateString()
  submittedDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class ShortlistBidDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class WonBidDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  awardedValue?: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  customerPoNumber?: string;

  @IsOptional()
  @IsDateString()
  decisionDate?: string;
}

export class LostBidDto {
  @IsString()
  @MaxLength(1000)
  reason!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  competitor?: string;

  @IsOptional()
  @IsDateString()
  decisionDate?: string;
}

export class NoBidDto {
  @IsString()
  @MaxLength(1000)
  reason!: string;
}
