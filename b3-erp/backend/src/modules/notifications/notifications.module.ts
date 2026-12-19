import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { NotificationService } from './services/notification.service';
import { EmailService } from './services/email.service';
import { NotificationsController } from './notifications.controller';
import { PushController } from './push.controller';
import { ItAdminModule } from '../it-admin/it-admin.module';
import { PushSubscriptionEntity } from './entities/push-subscription.entity';
import { SmsService } from './services/sms.service';
import { WebPushService } from './services/web-push.service';

@Module({
    imports: [
        TypeOrmModule.forFeature([PushSubscriptionEntity]),
        EventEmitterModule.forRoot(),
        ItAdminModule,
    ],
    controllers: [NotificationsController, PushController],
    providers: [NotificationService, EmailService, WebPushService, SmsService],
    exports: [NotificationService, EmailService, WebPushService, SmsService],
})
export class NotificationsModule { }
