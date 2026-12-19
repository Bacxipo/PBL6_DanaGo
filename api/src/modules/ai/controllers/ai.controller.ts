import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';
import { AiService } from '../services/ai.service';
import { SendChatMessageDto, GenerateItineraryAiDto } from '../dto/chat-ai.dto';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';

@Controller('ai')
@UseGuards(JwtAuthGuard)
export class AiController {
  constructor(private readonly aiService: AiService) { }

  @Get('sessions')
  async getUserSessions(@CurrentUser('sub') userId: number) {
    return this.aiService.getUserSessions(userId);
  }

  @Get('sessions/:id')
  async getSessionDetail(
    @Param('id', ParseIntPipe) sessionId: number,
    @CurrentUser('sub') userId: number,
  ) {
    return this.aiService.getSessionDetail(sessionId, userId);
  }

  @Delete('sessions/:id')
  async deleteSession(
    @Param('id', ParseIntPipe) sessionId: number,
    @CurrentUser('sub') userId: number,
  ) {
    return this.aiService.deleteSession(sessionId, userId);
  }

  @Post('chat')
  async sendMessage(
    @CurrentUser('sub') userId: number,
    @Body() dto: SendChatMessageDto,
  ) {
    return this.aiService.sendMessage(userId, dto);
  }

  @Post('generate-itinerary')
  async generateItinerary(
    @CurrentUser('sub') userId: number,
    @Body() dto: GenerateItineraryAiDto,
  ) {
    return this.aiService.generateItinerary(userId, dto);
  }
}
