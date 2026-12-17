import { IsBoolean } from 'class-validator';

export class ArticleFeedbackDto {
  @IsBoolean()
  helpful: boolean;
}
