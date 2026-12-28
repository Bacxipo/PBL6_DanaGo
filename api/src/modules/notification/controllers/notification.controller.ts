import {
  Body,
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { NotificationService } from '../services/notification.service';
import { NotificationResponseDto } from '../dto/notification-response.dto';
import { BroadcastNotificationDto } from '../dto/broadcast-notification.dto';
import { RegisterDeviceTokenDto, RemoveDeviceTokenDto } from '../dto/device-token.dto';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { RolesGuard } from '../../../shared/guards/roles.guard';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';

type Requester = { sub: number; role?: string };

// Mọi API thông báo đều yêu cầu đăng nhập và chỉ thao tác trên thông báo của chính mình
@UseGuards(JwtAuthGuard)
@Controller('notifications')
export class NotificationController {
  constructor(private readonly notificationService: NotificationService) {}

  @Post('broadcast')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  async broadcastNotification(@Body() dto: BroadcastNotificationDto) {
    return this.notificationService.broadcastToAllActiveUsers(dto);
  }

  @Get('me')
  async getMyNotifications(
    @CurrentUser('sub') userId: number,
  ): Promise<NotificationResponseDto[]> {
    return this.notificationService.getUserNotifications(userId);
  }

  @Get('user/:userId')
  async getUserNotifications(
    @Param('userId', ParseIntPipe) userId: number,
    @CurrentUser() user: Requester,
  ): Promise<NotificationResponseDto[]> {
    this.notificationService.assertSelfOrAdmin(userId, user);
    return this.notificationService.getUserNotifications(userId);
  }

  @Patch('read-all')
  async markAllAsRead(@CurrentUser('sub') userId: number) {
    return this.notificationService.markAllAsRead(userId);
  }

  @Patch('user/:userId/read-all')
  async markAllAsReadByUser(
    @Param('userId', ParseIntPipe) userId: number,
    @CurrentUser() user: Requester,
  ) {
    this.notificationService.assertSelfOrAdmin(userId, user);
    return this.notificationService.markAllAsRead(userId);
  }

  @Patch(':id/read')
  async markAsRead(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: Requester,
  ): Promise<NotificationResponseDto> {
    return this.notificationService.markAsRead(id, user);
  }

  @Post('device-token')
  async registerDeviceToken(
    @CurrentUser('sub') userId: number,
    @Body() dto: RegisterDeviceTokenDto,
  ) {
    return this.notificationService.registerDeviceToken(
      userId,
      dto.fcmToken,
      dto.platform,
    );
  }

  @Delete('device-token')
  async removeDeviceToken(
    @CurrentUser('sub') userId: number,
    @Body() dto: RemoveDeviceTokenDto,
  ) {
    return this.notificationService.removeDeviceToken(userId, dto.fcmToken);
  }

  @Post('device-token/remove')
  async removeDeviceTokenPost(
    @CurrentUser('sub') userId: number,
    @Body() dto: RemoveDeviceTokenDto,
  ) {
    return this.notificationService.removeDeviceToken(userId, dto.fcmToken);
  }

  @Delete(':id')
  async deleteNotification(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: Requester,
  ) {
    return this.notificationService.deleteNotification(id, user);
  }
}
