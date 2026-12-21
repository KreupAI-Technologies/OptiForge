import { Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export const PPE_CATEGORIES = [
  'Head',
  'Eye & face',
  'Hearing',
  'Respiratory',
  'Hand',
  'Foot',
  'Body',
  'Fall protection',
  'Other',
] as const;
export const PPE_CONDITIONS = ['New', 'Good', 'Fair', 'Poor', 'Damaged'] as const;

export class AddPpeItemDto {
  @IsString() @IsNotEmpty() @MaxLength(200) itemName: string;
  @IsIn(PPE_CATEGORIES as unknown as string[]) category: string;
  @IsOptional() @IsString() @MaxLength(50) size?: string;
  @Type(() => Number) @IsInt() @Min(0) reorderLevel: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) openingStock?: number;
  @IsOptional() @IsString() @MaxLength(200) supplier?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) leadTimeDays?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) replaceEveryDays?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) unitCost?: number;
}

export class UpdatePpeItemDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(200) itemName?: string;
  @IsOptional() @IsIn(PPE_CATEGORIES as unknown as string[]) category?: string;
  @IsOptional() @IsString() @MaxLength(50) size?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) reorderLevel?: number;
  @IsOptional() @IsString() @MaxLength(200) supplier?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) leadTimeDays?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) replaceEveryDays?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) unitCost?: number;
}

export class ReceivePpeStockDto {
  @Type(() => Number) @IsInt() @Min(1) quantity: number;
  @IsOptional() @IsString() @MaxLength(100) reference?: string;
  @IsOptional() @IsString() @MaxLength(200) supplier?: string;
}

export class IssuePpeDto {
  @IsString() @IsNotEmpty() stockId: string;
  @IsOptional() @IsString() @MaxLength(100) employeeId?: string;
  @IsString() @IsNotEmpty() @MaxLength(200) employeeName: string;
  @IsOptional() @IsString() @MaxLength(100) department?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) quantity?: number;
  @IsOptional() @IsDateString() replaceBy?: string;
  @IsOptional() @IsString() @MaxLength(500) remarks?: string;
}

export class ReturnPpeDto {
  @IsIn(PPE_CONDITIONS as unknown as string[]) condition: string;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class ReplacePpeDto {
  @IsIn(PPE_CONDITIONS as unknown as string[]) condition: string;
  @IsString() @IsNotEmpty() @MaxLength(500) reason: string;
}

export class LostPpeDto {
  @IsString() @IsNotEmpty() @MaxLength(500) note: string;
}

export class PpeConditionDto {
  @IsIn(PPE_CONDITIONS as unknown as string[]) condition: string;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}
