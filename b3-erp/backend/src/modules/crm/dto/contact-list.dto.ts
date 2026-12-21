import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsString,
  MaxLength,
} from 'class-validator';

export class AddListMembersDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(2000)
  @IsString({ each: true })
  contactIds: string[];
}

export class ListMemberStatusDto {
  @IsIn(['subscribed', 'unsubscribed', 'bounced'])
  status: string;
}

export class SendListEmailDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  subject: string;

  /** Plain text; {{firstName}}, {{lastName}}, {{email}}, {{customerName}} are filled per contact. */
  @IsString()
  @IsNotEmpty()
  @MaxLength(20000)
  body: string;
}
