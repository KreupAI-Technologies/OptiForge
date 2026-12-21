import {
  IsDateString,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  INFORMATION_REQUEST_PRIORITIES,
  INFORMATION_REQUEST_TYPES,
} from '../entities/information-request.entity';

const CHANNELS = ['email', 'phone', 'web', 'portal', 'meeting', 'chat', 'other'];

export class CreateInformationRequestDto {
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  subject!: string;

  @IsOptional()
  @IsString()
  @MaxLength(8000)
  description?: string;

  @IsOptional()
  @IsIn(INFORMATION_REQUEST_TYPES as unknown as string[])
  requestType?: string;

  @IsOptional()
  @IsIn(CHANNELS)
  channel?: string;

  @IsOptional()
  @IsIn(INFORMATION_REQUEST_PRIORITIES as unknown as string[])
  priority?: (typeof INFORMATION_REQUEST_PRIORITIES)[number];

  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  @IsString()
  leadId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  contactName?: string;

  @IsOptional()
  @IsEmail()
  contactEmail?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  contactPhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  assignedTo?: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string;
}

export class UpdateInformationRequestDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  subject?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8000)
  description?: string;

  @IsOptional()
  @IsIn(INFORMATION_REQUEST_TYPES as unknown as string[])
  requestType?: string;

  @IsOptional()
  @IsIn(CHANNELS)
  channel?: string;

  @IsOptional()
  @IsIn(INFORMATION_REQUEST_PRIORITIES as unknown as string[])
  priority?: (typeof INFORMATION_REQUEST_PRIORITIES)[number];

  @IsOptional()
  @IsString()
  @MaxLength(120)
  contactName?: string;

  @IsOptional()
  @IsEmail()
  contactEmail?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  contactPhone?: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string;
}

export class AssignInformationRequestDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  assignedTo!: string;
}

export class InformationRequestNoteDto {
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  note?: string;
}

export class RespondInformationRequestDto {
  @IsString()
  @MinLength(3)
  @MaxLength(8000)
  response!: string;
}

export class CancelInformationRequestDto {
  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  reason!: string;
}
