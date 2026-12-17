import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export const REQUISITION_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
export const REQUISITION_DEPARTMENTS = [
  'Service Operations',
  'Field Service',
  'Installation',
  'Maintenance',
  'Quality Assurance',
] as const;

export class RequisitionLineDto {
  @IsUUID()
  partId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  quantity!: number;
}

/** Raise a requisition from the spare-parts catalog. */
export class RaiseRequisitionDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => RequisitionLineDto)
  items!: RequisitionLineDto[];

  @IsOptional()
  @IsIn(REQUISITION_PRIORITIES as unknown as string[])
  priority?: string;

  @IsOptional()
  @IsIn(REQUISITION_DEPARTMENTS as unknown as string[])
  department?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  serviceRequestId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  customerName?: string;

  @IsOptional()
  @IsDateString()
  requiredDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  deliveryLocation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  justification?: string;

  /** Warehouse (id or code) the parts are to be issued from; defaults to the company's main store. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  warehouseId?: string;
}

export class RequisitionDecisionDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

/** Issue an approved requisition; the warehouse overrides the requisition's (id or code). */
export class IssueRequisitionDto extends RequisitionDecisionDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  warehouseId?: string;
}

/** Link a spare part to the inventory item it is stocked as (null itemId and itemCode unlink it). */
export class LinkSparePartItemDto {
  @IsOptional()
  @IsUUID()
  itemId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  itemCode?: string | null;
}
