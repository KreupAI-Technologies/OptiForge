import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  TICKET_CHANNELS,
  TICKET_PRIORITIES,
  TICKET_TYPES,
} from '../services/support-desk.service';

const list = (xs: readonly string[]) => xs as unknown as string[];

export class CreateSupportTicketDto {
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  subject!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(10000)
  description!: string;

  @IsOptional()
  @IsIn(list(TICKET_PRIORITIES))
  priority?: string;

  @IsOptional()
  @IsIn(list(TICKET_CHANNELS))
  channel?: string;

  @IsOptional()
  @IsIn(list(TICKET_TYPES))
  ticketType?: string;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  customerName?: string;

  @IsOptional()
  @IsEmail()
  customerEmail?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  customerPhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  companyName?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}

export class UpdateSupportTicketDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  subject?: string;

  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(10000)
  description?: string;

  @IsOptional()
  @IsIn(list(TICKET_PRIORITIES))
  priority?: string;

  @IsOptional()
  @IsIn(list(TICKET_CHANNELS))
  channel?: string;

  @IsOptional()
  @IsIn(list(TICKET_TYPES))
  ticketType?: string;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}

export class AssignSupportTicketDto {
  @IsString()
  agentId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  team?: string;
}

export class SupportTicketReasonDto {
  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  reason!: string;
}

export class SupportTicketOptionalReasonDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  reason?: string;
}

export class SupportTicketCommentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(10000)
  content!: string;

  @IsOptional()
  @IsBoolean()
  internal?: boolean;
}

export class ResolveSupportTicketDto {
  @IsString()
  @MinLength(3)
  @MaxLength(5000)
  resolution!: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  notes?: string;
}

export class EscalateSupportTicketDto {
  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  reason!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  escalateTo?: string;
}

export class RateSupportTicketDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  score!: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  feedback?: string;
}
