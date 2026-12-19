import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AiController } from './controllers/ai.controller';
import { AiService } from './services/ai.service';
import { AiRepository } from './repositories/ai.repository';
import { IdentityModule } from '../identity/identity.module';
import { ItineraryModule } from '../itinerary/itinerary.module';
import { FavoriteModule } from '../favorite/favorite.module';

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET || 'danago_secret_key_change_in_production',
      signOptions: { expiresIn: '7d' },
    }),
    IdentityModule,
    ItineraryModule,
    FavoriteModule,
  ],
  controllers: [AiController],
  providers: [AiService, AiRepository],
  exports: [AiService],
})
export class AiModule { }
