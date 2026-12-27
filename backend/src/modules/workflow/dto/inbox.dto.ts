import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

export const INBOX_FOLDERS = ['inbox', 'snoozed', 'sent', 'done', 'all', 'queue'] as const;
export type InboxFolder = (typeof INBOX_FOLDERS)[number];
export const INBOX_FILTERS = ['unread', 'flagged', 'overdue', 'due-soon'] as const;
export type InboxFilter = (typeof INBOX_FILTERS)[number];
export const INBOX_SORTS = ['newest', 'oldest', 'due', 'priority'] as const;
export type InboxSort = (typeof INBOX_SORTS)[number];

/** Most items one call may act on. */
export const INBOX_BATCH = 100;

export class InboxQueryDto {
  @IsOptional()
  @IsIn(INBOX_FOLDERS)
  folder?: InboxFolder;

  @IsOptional()
  @IsIn(INBOX_FILTERS)
  filter?: InboxFilter;

  @IsOptional()
  @IsIn(INBOX_SORTS)
  sort?: InboxSort;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  type?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  pageSize?: number;
}

class InboxKeysDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(INBOX_BATCH)
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  keys: string[];
}

export class InboxActionDto extends InboxKeysDto {
  @IsIn(['approve', 'reject', 'send-back', 'delegate'])
  action: 'approve' | 'reject' | 'send-back' | 'delegate';

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comment?: string;

  /** Who takes over, for `delegate`. */
  @ValidateIf((o: InboxActionDto) => o.action === 'delegate')
  @IsUUID()
  toUserId?: string;
}

export class InboxMarksDto extends InboxKeysDto {
  @IsOptional()
  @IsBoolean()
  read?: boolean;

  @IsOptional()
  @IsBoolean()
  flagged?: boolean;

  /** When the item comes back to the inbox; null brings it back now. */
  @IsOptional()
  @ValidateIf((o: InboxMarksDto) => o.snoozedUntil !== null)
  @IsISO8601()
  snoozedUntil?: string | null;
}
