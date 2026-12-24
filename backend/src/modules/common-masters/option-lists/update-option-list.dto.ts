import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

const trimmed = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class OptionListValueDto {
  @Transform(trimmed)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  value: string;

  @Transform(trimmed)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  label: string;

  @IsBoolean()
  isActive: boolean;
}

export class UpdateOptionListDto {
  /** The whole list, in the order it is offered. Left out for a list that reads a master. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => OptionListValueDto)
  values?: OptionListValueDto[];

  /** null = start on the first value. */
  @IsOptional()
  @IsString()
  @MaxLength(255)
  defaultValue?: string | null;
}
