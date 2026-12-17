import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { KnowledgeCategory } from '../entities/knowledge-base.entity';

export const ARTICLE_STATUSES = ['draft', 'published'] as const;
export const GUIDE_DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export const MANUAL_FORMATS = ['pdf', 'doc', 'epub'] as const;

export class KnowledgeVoteDto {
  @IsBoolean()
  helpful!: boolean;
}

export class CreateKnowledgeArticleDto {
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  title!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100000)
  content!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  summary?: string;

  @IsOptional()
  @IsIn(Object.values(KnowledgeCategory))
  category?: KnowledgeCategory;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(50, { each: true })
  tags?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(100)
  productModel?: string;

  @IsOptional()
  @IsBoolean()
  featured?: boolean;

  /** draft keeps it hidden from readers; published shows it now. Default draft. */
  @IsOptional()
  @IsIn(ARTICLE_STATUSES as unknown as string[])
  status?: string;
}

export class UpdateKnowledgeArticleDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  title?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100000)
  content?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  summary?: string;

  @IsOptional()
  @IsIn(Object.values(KnowledgeCategory))
  category?: KnowledgeCategory;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(50, { each: true })
  tags?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(100)
  productModel?: string;

  @IsOptional()
  @IsBoolean()
  featured?: boolean;
}

export class CreateKnowledgeFaqDto {
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  question!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(20000)
  answer!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @IsOptional()
  @IsBoolean()
  featured?: boolean;

  /** Publish straight away (active) or keep as a draft (inactive). Default active. */
  @IsOptional()
  @IsIn(['active', 'inactive'])
  status?: string;
}

export class UpdateKnowledgeFaqDto {
  @IsOptional()
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  question?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(20000)
  answer?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @IsOptional()
  @IsBoolean()
  featured?: boolean;
}

export class CreateKnowledgeManualDto {
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  productModel?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  language?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100000)
  pages?: number;

  @IsOptional()
  @IsDateString()
  datePublished?: string;

  @IsOptional()
  @IsBoolean()
  featured?: boolean;

  /** Attachment id returned by POST /attachments for the manual's file. */
  @IsOptional()
  @IsUUID()
  attachmentId?: string;
}

export class UpdateKnowledgeManualDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  productModel?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  language?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100000)
  pages?: number;

  @IsOptional()
  @IsBoolean()
  featured?: boolean;

  @IsOptional()
  @IsUUID()
  attachmentId?: string;
}

export class TroubleshootingGuideDto {
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @IsOptional()
  @IsIn(GUIDE_DIFFICULTIES as unknown as string[])
  difficulty?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10000)
  timeEstimateMinutes?: number;

  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  symptoms!: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  causes?: string[];

  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(1000, { each: true })
  steps!: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(150, { each: true })
  relatedProducts?: string[];

  @IsOptional()
  @IsBoolean()
  requiresService?: boolean;

  @IsOptional()
  @IsIn(['draft', 'published'])
  status?: string;
}
