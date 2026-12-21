import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export const FEEDBACK_TYPES = ['praise', 'constructive', 'suggestion'] as const;
export const FEEDBACK_CATEGORIES = [
  'general',
  'teamwork',
  'communication',
  'technical',
  'leadership',
  'delivery',
  'customer_focus',
] as const;

/** POST hr/performance/feedback: the signed-in employee's feedback to a colleague. */
export class GiveFeedbackDto {
  @IsUUID()
  toEmployeeId!: string;

  @IsIn(FEEDBACK_TYPES as unknown as string[])
  type!: string;

  @IsOptional()
  @IsIn(FEEDBACK_CATEGORIES as unknown as string[])
  category?: string;

  @IsString()
  @MinLength(10)
  @MaxLength(5000)
  message!: string;

  @IsOptional()
  @IsBoolean()
  anonymous?: boolean;

  /** Answering a feedback request addressed to the signed-in employee. */
  @IsOptional()
  @IsUUID()
  requestId?: string;
}

/** POST hr/performance/feedback/requests: ask colleagues for feedback on oneself. */
export class RequestFeedbackDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @IsUUID('all', { each: true })
  fromEmployeeIds!: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsIn(FEEDBACK_CATEGORIES as unknown as string[], { each: true })
  topics?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  message?: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string;
}

export class DeclineRequestDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}
