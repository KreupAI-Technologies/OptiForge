import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class LockBomDto {
  @IsString()
  @MaxLength(64)
  projectId: string;

  @IsBoolean()
  locked: boolean;
}

export class BoqLineDto {
  @IsString()
  @MaxLength(500)
  description: string;

  @IsNumber()
  @Min(0)
  quantity: number;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  unit?: string;

  @IsNumber()
  @Min(0)
  rate: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  specifications?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  itemCode?: string;
}

export class BoqBulkItemsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(2000)
  @ValidateNested({ each: true })
  @Type(() => BoqLineDto)
  items: BoqLineDto[];
}

export class ReasonDto {
  @IsString()
  @MaxLength(2000)
  reason: string;
}

export class InitiateClosureDto {
  @IsOptional()
  @IsNumber()
  @Min(1)
  rating?: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  feedback?: string;
}

export class SignHandoverDto {
  @IsString()
  @MaxLength(255)
  signatory: string;

  @IsString()
  @MaxLength(255)
  title: string;

  /** Drawn signature from the client approval page (data URL); accepted, not stored yet. */
  @IsOptional()
  @IsString()
  @MaxLength(500000)
  signatureData?: string;
}

export class AddNestingAssetDto {
  @IsString()
  @MaxLength(255)
  fileName: string;

  @IsString()
  @MaxLength(100)
  fileType: string;

  @IsString()
  @MaxLength(64)
  attachmentId: string;
}

export class NestingStatusDto {
  @IsString()
  @MaxLength(20)
  status: 'pending' | 'approved' | 'obsolete';
}

export class LogProductionOperationDto {
  @IsString()
  @MaxLength(64)
  projectId: string;

  @IsString()
  @MaxLength(30)
  operationType: 'laser' | 'bending' | 'etching' | 'welding' | 'powder_coating' | 'assembly';

  @IsOptional()
  @IsString()
  @MaxLength(100)
  machineId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  operatorId?: string;

  @IsOptional()
  @IsString()
  startTime?: string;

  @IsOptional()
  @IsString()
  endTime?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  yieldCount?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  rejectCount?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  idleReason?: string;
}

export class CorrectiveActionDto {
  @IsString()
  @MaxLength(2000)
  description: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  responsibleParty?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  targetDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  severity?: string;
}
