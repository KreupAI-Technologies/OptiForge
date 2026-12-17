import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

/** Body of POST crm/tickets/:id/resolve. */
export class ResolveTicketDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  resolution: string;
}
