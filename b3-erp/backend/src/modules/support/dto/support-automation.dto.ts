import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class AutomationTicketDto {
  @IsUUID()
  ticketId!: string;
}

export class AssignmentSettingsDto {
  @IsOptional()
  @IsBoolean()
  autoAssignEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  notifyAgentOnAssign?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  maxTicketsPerAgent?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  loadBalancingThreshold?: number;
}

export class SuggestReplyDto {
  @IsUUID()
  ticketId!: string;

  @IsOptional()
  @IsIn(['professional', 'friendly', 'empathetic', 'technical', 'concise'])
  tone?: string;
}

export class SendReplyDto {
  @IsUUID()
  ticketId!: string;

  @IsString()
  @MaxLength(20000)
  content!: string;

  @IsOptional()
  @IsUUID()
  templateId?: string;
}

export class TemplateFeedbackDto {
  @IsBoolean()
  helpful!: boolean;
}
