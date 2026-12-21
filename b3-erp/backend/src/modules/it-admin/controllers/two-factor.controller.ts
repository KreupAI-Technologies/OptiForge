import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';
import { TwoFactorService } from '../services/two-factor.service';

export class TwoFactorPolicyDto {
  @IsBoolean()
  everyoneRequired: boolean;
}

@ApiTags('IT Admin - Two-Factor Auth')
@Controller('it-admin/two-factor')
export class TwoFactorController {
  constructor(private readonly service: TwoFactorService) {}

  @Get()
  @ApiOperation({
    summary:
      "Who must use two-factor, who has it set up, recovery codes left (this company's users)",
  })
  overview() {
    return this.service.overview();
  }

  @Put('policy')
  @ApiOperation({
    summary: 'Require two-factor for every user of this company (password policy "MFA required")',
  })
  setPolicy(@Body() dto: TwoFactorPolicyDto) {
    return this.service.setEveryoneRequired(dto.everyoneRequired);
  }

  @Post('users/:id/reset')
  @ApiOperation({ summary: "Clear a user's authenticator and recovery codes (lost device)" })
  reset(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.reset(id);
  }

  @Post('users/:id/remind')
  @ApiOperation({ summary: 'Email a user asking them to set up two-factor' })
  remind(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.remind(id);
  }
}
