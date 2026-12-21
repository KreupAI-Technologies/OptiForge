import { IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export const RECOGNITION_CATEGORIES = [
  'teamwork',
  'innovation',
  'excellence',
  'customer_focus',
  'integrity',
  'ownership',
  'safety',
  'quality',
] as const;
export const RECOGNITION_TYPES = ['kudos', 'spot_award', 'milestone'] as const;

/** POST hr/recognitions: the signed-in user recognises a colleague. */
export class CreateRecognitionDto {
  @IsUUID()
  toEmployeeId!: string;

  @IsIn(RECOGNITION_CATEGORIES as unknown as string[])
  category!: string;

  @IsOptional()
  @IsIn(RECOGNITION_TYPES as unknown as string[])
  recognitionType?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title!: string;

  @IsString()
  @MinLength(5)
  @MaxLength(2000)
  message!: string;

  @IsOptional()
  @IsIn(['public', 'private'])
  visibility?: string;
}

export class RecognitionCommentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  body!: string;
}
