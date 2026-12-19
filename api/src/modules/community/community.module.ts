import { Module } from '@nestjs/common';
import { ReviewController } from './controllers/review.controller';
import { ReviewService } from './services/review.service';
import { ReviewRepository } from './repositories/review.repository';
import { JwtService } from '@nestjs/jwt';
import { DestinationModule } from '../destination/destination.module';

@Module({
  imports: [DestinationModule],
  controllers: [ReviewController],
  providers: [ReviewService, ReviewRepository, JwtService],
  exports: [ReviewService],
})
export class CommunityModule {}
