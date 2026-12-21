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

export const HAZARD_CATEGORIES = [
  'Mechanical',
  'Electrical',
  'Chemical',
  'Physical',
  'Ergonomic',
  'Fire',
  'Biological',
  'Psychosocial',
  'Other',
];
export const CONTROL_HIERARCHY = [
  'Elimination',
  'Substitution',
  'Engineering',
  'Administrative',
  'PPE',
];

export class IdentifyHazardDto {
  @IsString() @IsNotEmpty() @MaxLength(200) title: string;
  @IsIn(HAZARD_CATEGORIES) category: string;
  @IsString() @IsNotEmpty() @MaxLength(200) location: string;
  @IsOptional() @IsString() @MaxLength(100) department?: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsString() @MaxLength(100) activity?: string;
}

export class AssessRiskDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(5) severity: number;
  @Type(() => Number) @IsInt() @Min(1) @Max(5) likelihood: number;
  @IsString() @IsNotEmpty() @MaxLength(200) owner: string;
  @IsOptional() @IsString() @MaxLength(2000) existingControls?: string;
}

export class AddControlDto {
  @IsString() @IsNotEmpty() @MaxLength(500) control: string;
  @IsIn(CONTROL_HIERARCHY) hierarchy: string;
  @IsString() @IsNotEmpty() @MaxLength(200) owner: string;
  @IsDateString() dueDate: string;
}

export class ImplementControlDto {
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class ResidualRiskDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(5) severity: number;
  @Type(() => Number) @IsInt() @Min(1) @Max(5) likelihood: number;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class CloseHazardDto {
  @IsString() @IsNotEmpty() @MaxLength(1000) note: string;
}
