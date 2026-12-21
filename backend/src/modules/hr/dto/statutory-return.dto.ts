import { Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class GenerateReturnDto {
  @IsIn(['pf', 'esi', 'pt', 'tds'])
  kind: 'pf' | 'esi' | 'pt' | 'tds';

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  month: number;

  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  year: number;
}

export class FileReturnDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  challanNumber: string;

  @IsDateString()
  paidOn: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  acknowledgementNumber?: string;
}
