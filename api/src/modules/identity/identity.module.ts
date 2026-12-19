import { Module, forwardRef } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './controllers/auth.controller';
import { UserController } from './controllers/user.controller';
import { AuthService } from './services/auth.service';
import { UserService } from './services/user.service';
import { UserRepository } from './repositories/user.repository';
import { PasswordResetService } from './services/password-reset.service';
import { NotificationModule } from '../notification/notification.module';
import { DestinationModule } from '../destination/destination.module';

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET || 'danago_secret_key_change_in_production',
      signOptions: { expiresIn: '7d' },
    }),
    NotificationModule,
    forwardRef(() => DestinationModule),
  ],
  controllers: [AuthController, UserController],
  providers: [AuthService, UserService, UserRepository, PasswordResetService],
  exports: [AuthService, UserService, PasswordResetService, JwtModule],
})
export class IdentityModule { }
