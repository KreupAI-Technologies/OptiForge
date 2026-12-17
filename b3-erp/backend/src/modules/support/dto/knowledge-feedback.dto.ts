import { IsBoolean } from 'class-validator';

/** One "was this helpful?" answer on a knowledge record. */
export class KnowledgeFeedbackDto {
  @IsBoolean()
  helpful!: boolean;
}
