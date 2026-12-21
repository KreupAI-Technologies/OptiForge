import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class BomComponentRowDto {
  @ApiPropertyOptional() @IsOptional() @IsString() itemId?: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(100) itemCode: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) itemName: string;
  @ApiPropertyOptional() @IsOptional() @IsString() description?: string;
  @ApiProperty() @IsNumber() @Min(0.000001) quantity: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) uom?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() itemType?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) scrapPercentage?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) unitCost?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) level?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) sequenceNumber?: number;
  @ApiPropertyOptional({ enum: ['make', 'buy'] })
  @IsOptional()
  @IsIn(['make', 'buy'])
  makeOrBuy?: string;
}

/** PUT /production/bom/:id/components: the full component list of a draft BOM. */
export class ReplaceBomComponentsDto {
  @ApiProperty({ type: [BomComponentRowDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => BomComponentRowDto)
  components: BomComponentRowDto[];
}
