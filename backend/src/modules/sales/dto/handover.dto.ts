import { IsBoolean, IsDateString, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateHandoverDto {
  @IsString()
  orderId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  projectName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  projectManager?: string;

  @IsOptional()
  @IsDateString()
  clientRequestDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  notes?: string;
}

export class UpdateHandoverDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  projectName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  projectManager?: string;

  @IsOptional()
  @IsString()
  clientRequestDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  notes?: string;
}

export class AddHandoverDocumentDto {
  @IsString()
  @MaxLength(200)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  type?: string;

  @IsOptional()
  @IsBoolean()
  required?: boolean;
}

export class ProvideHandoverDocumentDto {
  /** Id of a file uploaded through POST /attachments. */
  @IsOptional()
  @IsUUID()
  attachmentId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  fileName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8000)
  content?: string;
}

export class RejectHandoverDto {
  @IsString()
  @MaxLength(2000)
  reason!: string;
}

export class AcceptHandoverDto {
  @IsDateString()
  startDate!: string;

  @IsDateString()
  endDate!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  projectManager?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  projectType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  location?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  remarks?: string;
}
