import { PartialType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { SEGMENT_FIELDS, SEGMENT_OPERATORS } from '../engines/segment-criteria';

export class SegmentRuleDto {
  @IsIn(Object.keys(SEGMENT_FIELDS))
  field: string;

  @IsIn([...SEGMENT_OPERATORS])
  operator: string;

  @IsString()
  @MaxLength(500)
  value: string;
}

export class SegmentCriteriaDto {
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => SegmentRuleDto)
  criteria: SegmentRuleDto[];
}

/** Body of POST crm/customer-segments. Counts and revenue are measured on read, never sent. */
export class CreateCustomerSegmentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @IsOptional() @IsString() @MaxLength(2000) description?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => SegmentRuleDto)
  criteria?: SegmentRuleDto[];

  @IsOptional()
  @IsIn(['purple', 'blue', 'green', 'red', 'yellow', 'orange', 'teal', 'gray'])
  color?: string;
  @IsOptional() @IsIn(['active', 'inactive']) status?: string;
}

export class UpdateCustomerSegmentDto extends PartialType(CreateCustomerSegmentDto) {}
