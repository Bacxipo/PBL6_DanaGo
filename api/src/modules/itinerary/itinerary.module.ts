import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ItineraryController } from './controllers/itinerary.controller';
import { ItineraryService } from './services/itinerary.service';
import { ItineraryRepository } from './repositories/itinerary.repository';
import { DestinationModule } from '../destination/destination.module';
import { LodgingModule } from '../lodging/lodging.module';
import { DiningModule } from '../dining/dining.module';
import { IdentityModule } from '../identity/identity.module';

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET || 'danago_secret_key_change_in_production',
      signOptions: { expiresIn: '7d' },
    }),
    DestinationModule,
    LodgingModule,
    DiningModule,
    IdentityModule,
  ],
  controllers: [ItineraryController],
  providers: [ItineraryService, ItineraryRepository],
  exports: [ItineraryService],
})
export class ItineraryModule { }
