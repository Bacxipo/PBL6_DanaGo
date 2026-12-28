import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { NotificationController } from './controllers/notification.controller';
import { NotificationService } from './services/notification.service';
import { FcmService } from './services/fcm.service';
import { NotificationRepository } from './repositories/notification.repository';
import { NotificationGateway } from './gateways/notification.gateway';
import { getJwtSecret } from '../../shared/utils/jwt.utils';

@Module({
  imports: [
    JwtModule.register({
      secret: getJwtSecret(),
      signOptions: { expiresIn: '7d' },
    }),
  ],
  controllers: [NotificationController],
  providers: [NotificationService, FcmService, NotificationRepository, NotificationGateway],
  exports: [NotificationService],
})
export class NotificationModule { }
