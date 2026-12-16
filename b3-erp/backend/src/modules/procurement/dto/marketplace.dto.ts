import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PRPriority } from '../entities/purchase-requisition.entity';

export class MarketplaceCartLineDto {
  @IsUUID()
  catalogItemId!: string;

  @IsNumber()
  @Min(0.0001)
  @Max(1_000_000)
  quantity!: number;
}

/** Turns a marketplace cart into a draft purchase requisition. */
export class MarketplaceCheckoutDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => MarketplaceCartLineDto)
  items!: MarketplaceCartLineDto[];

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  purpose?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  department?: string;

  @IsOptional()
  @IsDateString()
  requiredByDate?: string;

  @IsOptional()
  @IsEnum(PRPriority)
  priority?: PRPriority;
}
