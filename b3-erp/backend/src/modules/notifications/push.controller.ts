import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsString, Matches, MaxLength } from 'class-validator';
import { TenantContext } from '../../common/tenancy/tenant-context';
import { SmsService } from './services/sms.service';
import { WebPushService } from './services/web-push.service';

export class PushSubscribeDto {
  @IsString()
  @MaxLength(2000)
  endpoint: string;

  @IsString()
  @MaxLength(255)
  @Matches(/^[A-Za-z0-9_-]+=*$/)
  p256dh: string;

  @IsString()
  @MaxLength(255)
  @Matches(/^[A-Za-z0-9_-]+=*$/)
  auth: string;
}

export class PushUnsubscribeDto {
  @IsString()
  @MaxLength(2000)
  endpoint: string;
}

function me(): string {
  const userId = TenantContext.current()?.userId;
  if (!userId) throw new UnauthorizedException();
  return userId;
}

/** The signed-in user's browser push subscriptions. */
@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('notifications/push')
export class PushController {
  constructor(
    private readonly push: WebPushService,
    private readonly sms: SmsService,
  ) {}

  @Get('config')
  @ApiOperation({
    summary:
      "Whether browser push and SMS are set up, the VAPID public key, and this user's subscription count",
  })
  async config() {
    const userId = me();
    return {
      pushEnabled: this.push.isConfigured(),
      publicKey: this.push.publicKey(),
      subscriptions: this.push.isConfigured() ? await this.push.countFor(userId) : 0,
      smsEnabled: this.sms.isConfigured(),
    };
  }

  @Post('subscriptions')
  @ApiOperation({ summary: "Save this browser's push subscription for the signed-in user" })
  subscribe(@Body() dto: PushSubscribeDto, @Headers('user-agent') userAgent?: string) {
    return this.push.subscribe(me(), dto, userAgent);
  }

  @Delete('subscriptions')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Remove this browser's push subscription" })
  unsubscribe(@Body() dto: PushUnsubscribeDto) {
    return this.push.unsubscribe(me(), dto.endpoint);
  }
}
