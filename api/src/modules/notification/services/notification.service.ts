import { ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { NotificationType } from '@prisma/client';
import { NotificationRepository } from '../repositories/notification.repository';
import { NotificationMapper } from '../mappers/notification.mapper';
import { NotificationResponseDto } from '../dto/notification-response.dto';
import { BroadcastNotificationDto } from '../dto/broadcast-notification.dto';
import { NotificationGateway } from '../gateways/notification.gateway';

type Requester = { sub: number; role?: string };

@Injectable()
export class NotificationService {
  constructor(
    private readonly notificationRepository: NotificationRepository,
    @Optional() private readonly notificationGateway?: NotificationGateway,
  ) {}

  assertSelfOrAdmin(userId: number, user: Requester) {
    if (userId !== Number(user.sub) && user.role !== 'ADMIN') {
      throw new ForbiddenException('Bạn chỉ được thao tác trên thông báo của chính mình.');
    }
  }

  async getUserNotifications(userId: number): Promise<NotificationResponseDto[]> {
    const list = await this.notificationRepository.findByUserId(userId);
    return list.map((item) => NotificationMapper.toResponseDto(item));
  }

  async markAsRead(id: number, user: Requester): Promise<NotificationResponseDto> {
    await this.findOwned(id, user);
    const item = await this.notificationRepository.markAsRead(id);
    return NotificationMapper.toResponseDto(item);
  }

  async markAllAsRead(userId: number) {
    return this.notificationRepository.markAllAsRead(userId);
  }

  async deleteNotification(id: number, user: Requester) {
    await this.findOwned(id, user);
    return this.notificationRepository.deleteNotification(id);
  }

  async createNotification(data: {
    userId: number;
    type: NotificationType;
    title?: string;
    content?: string;
    referenceType?: string;
    referenceId?: number;
  }) {
    const created = await this.notificationRepository.create(data);
    this.notificationGateway?.emitToUser(
      created.userId,
      NotificationMapper.toResponseDto(created),
    );
    return created;
  }

  async createManyNotifications(
    data: Array<{
      userId: number;
      type: NotificationType;
      title?: string;
      content?: string;
      referenceType?: string;
      referenceId?: number;
    }>,
  ) {
    const result = await this.notificationRepository.createMany(data);
    if (Array.isArray(result)) {
      for (const item of result) {
        this.notificationGateway?.emitToUser(
          item.userId,
          NotificationMapper.toResponseDto(item),
        );
      }
      return { count: result.length };
    }
    return result;
  }

  /** Gửi thông báo toàn hệ thống tới mọi tài khoản đang hoạt động theo từng batch. */
  async broadcastToAllActiveUsers(
    dto: BroadcastNotificationDto,
  ): Promise<{ count: number }> {
    const userIds = await this.notificationRepository.findActiveUserIds();
    if (userIds.length === 0) return { count: 0 };

    const title = dto.title.trim();
    const content = dto.content.trim();
    const type = dto.type ?? NotificationType.SYSTEM;

    // Chia batch tránh vượt giới hạn parameter của PostgreSQL khi số lượng user tăng
    const BATCH_SIZE = 500;
    let totalCount = 0;
    for (let i = 0; i < userIds.length; i += BATCH_SIZE) {
      const batch = userIds.slice(i, i + BATCH_SIZE);
      const res = await this.createManyNotifications(
        batch.map((userId) => ({ userId, type, title, content })),
      );
      totalCount += res.count;
    }

    return { count: totalCount };
  }

  private async findOwned(id: number, user: Requester) {
    const item = await this.notificationRepository.findById(id);
    if (!item) {
      throw new NotFoundException(`Notification with ID ${id} not found.`);
    }
    this.assertSelfOrAdmin(item.userId, user);
    return item;
  }
}
