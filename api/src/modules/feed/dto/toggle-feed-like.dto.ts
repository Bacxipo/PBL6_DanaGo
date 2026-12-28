import { IsEnum, IsOptional } from 'class-validator';
import { FeedReactionType } from '@prisma/client';

export class ToggleFeedLikeDto {
  @IsOptional()
  @IsEnum(FeedReactionType, { message: 'Loại cảm xúc không hợp lệ.' })
  type?: FeedReactionType;
}
