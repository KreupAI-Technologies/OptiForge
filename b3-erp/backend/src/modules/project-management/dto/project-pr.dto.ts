import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class ProjectPrLineDto {
  @IsUUID()
  bomDetailId: string;

  @IsNumber()
  @Min(0.001)
  quantity: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  preferredVendor?: string;
}

export class GenerateProjectPrDto {
  @IsUUID()
  projectId: string;

  @IsUUID()
  bomHeaderId: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => ProjectPrLineDto)
  lines: ProjectPrLineDto[];

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  requiredByDate?: string;
}
