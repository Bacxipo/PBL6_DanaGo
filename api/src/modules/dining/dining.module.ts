import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { DiningController } from './controllers/dining.controller';
import { DiningService } from './services/dining.service';
import { DiningRepository } from './repositories/dining.repository';

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET || 'danago_secret_key_change_in_production',
      signOptions: { expiresIn: '7d' },
    }),
  ],
  controllers: [DiningController],
  providers: [DiningService, DiningRepository],
  exports: [DiningService, DiningRepository],
})
export class DiningModule {}
