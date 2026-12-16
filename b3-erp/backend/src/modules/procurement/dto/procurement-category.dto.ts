import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export const CATEGORY_SUPPLIER_ROLES = ['primary', 'secondary', 'backup'] as const;
export type CategorySupplierRole = (typeof CATEGORY_SUPPLIER_ROLES)[number];

export class CategorySupplierAssignmentDto {
  @IsString()
  @MaxLength(100)
  vendorId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  vendorName?: string;

  @IsIn(CATEGORY_SUPPLIER_ROLES)
  role!: CategorySupplierRole;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  allocationPct?: number;
}

/** Replaces the category's supplier assignments. */
export class AssignCategorySuppliersDto {
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => CategorySupplierAssignmentDto)
  suppliers!: CategorySupplierAssignmentDto[];
}

/** Sets the category budget and savings target. */
export class SetCategoryBudgetDto {
  @IsNumber()
  @Min(0)
  budget!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  savingsTarget?: number;
}
