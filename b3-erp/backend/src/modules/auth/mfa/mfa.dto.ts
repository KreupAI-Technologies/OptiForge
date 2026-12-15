import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class MfaVerifyDto {
  @ApiProperty({ description: 'Token returned by POST /auth/login' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  mfaToken: string;

  @ApiProperty({ description: '6-digit code from the app, or a recovery code' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  code: string;
}

export class MfaSetupDto {
  @ApiPropertyOptional({ description: 'Enrolment token from POST /auth/login' })
  @IsOptional()
  @IsString()
  @MaxLength(4096)
  mfaToken?: string;
}

export class MfaEnableDto {
  @ApiProperty({ description: 'setupToken returned by POST /auth/mfa/setup' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  setupToken: string;

  @ApiProperty({ description: '6-digit code from the app' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  code: string;
}

export class MfaCodeDto {
  @ApiProperty({ description: '6-digit code from the app, or a recovery code' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  code: string;
}
