import { IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * What a signed-in user may change on their own account. Email, username,
 * roles, department and designation stay with IT admin.
 */
export class UpdateOwnProfileDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  firstName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  lastName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  phoneNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  location?: string;
}
