import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class PriceLineDto {
  @IsString()
  @MaxLength(100)
  productCode: string;

  @IsNumber()
  @Min(0)
  quantity: number;
}

export class PriceLinesDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  customerId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  customerName?: string;

  @IsOptional()
  @IsDateString()
  date?: string;

  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => PriceLineDto)
  lines: PriceLineDto[];
}

export class BulkPriceUpdateDto {
  /** Percentage change, e.g. 5 for +5% or -3 for -3%. */
  @IsNumber()
  percent: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  category?: string;

  @IsOptional()
  @IsDateString()
  effectiveFrom?: string;
}
