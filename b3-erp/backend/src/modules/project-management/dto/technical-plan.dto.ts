import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class CreateAccessoryItemDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  category: string;

  @IsString()
  @MinLength(1)
  @MaxLength(300)
  name: string;

  @IsNumber()
  @Min(0.001)
  quantity: number;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  unit?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

class GlassSpecDto {
  @IsString() @MaxLength(100) type: string;
  @IsString() @MaxLength(50) thickness: string;
  @IsString() @MaxLength(100) finish: string;
  @IsString() @MaxLength(2000) notes: string;
}

class WoodSpecDto {
  @IsString() @MaxLength(100) core: string;
  @IsString() @MaxLength(100) finish: string;
  @IsString() @MaxLength(100) edgeBand: string;
  @IsString() @MaxLength(2000) notes: string;
}

class StoneSpecDto {
  @IsString() @MaxLength(100) material: string;
  @IsString() @MaxLength(50) thickness: string;
  @IsString() @MaxLength(100) edgeProfile: string;
  @IsString() @MaxLength(2000) notes: string;
}

class MetalSpecDto {
  @IsString() @MaxLength(100) material: string;
  @IsString() @MaxLength(50) gauge: string;
  @IsString() @MaxLength(100) finish: string;
  @IsString() @MaxLength(2000) notes: string;
}

export class ShutterSpecsDto {
  @ValidateNested() @Type(() => GlassSpecDto) glass: GlassSpecDto;
  @ValidateNested() @Type(() => WoodSpecDto) wood: WoodSpecDto;
  @ValidateNested() @Type(() => StoneSpecDto) stone: StoneSpecDto;
  @ValidateNested() @Type(() => MetalSpecDto) metal: MetalSpecDto;
}

export class ConfirmDrawingPlanDto {
  @IsIn(['Low', 'Medium', 'High', 'Complex'])
  complexity: 'Low' | 'Medium' | 'High' | 'Complex';

  @IsInt()
  @Min(1)
  @Max(50)
  resources: number;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  startDate: string;
}
