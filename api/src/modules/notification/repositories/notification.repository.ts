import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/database/prisma.service';
import { NotificationEntity } from '../entities/notification.entity';
import { NotificationType, UserStatus } from '@prisma/client';

@Injectable()
export class NotificationRepository {
  constructor(private readonly prisma: PrismaService) { }

  async findByUserId(userId: number): Promise<NotificationEntity[]> {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findById(id: number): Promise<NotificationEntity | null> {
    return this.prisma.notification.findUnique({ where: { id } });
  }

  async markAsRead(id: number): Promise<NotificationEntity> {
    return this.prisma.notification.update({
      where: { id },
      data: { isRead: true },
    });
  }

  async markAllAsRead(userId: number) {
    return this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
  }

  async deleteNotification(id: number) {
    return this.prisma.notification.delete({
      where: { id },
    });
  }

  async create(data: {
    userId: number;
    type: NotificationType;
    title?: string;
    content?: string;
    referenceType?: string;
    referenceId?: number;
  }): Promise<NotificationEntity> {
    return this.prisma.notification.create({
      data,
    });
  }

  async createMany(
    data: Array<{
      userId: number;
      type: NotificationType;
      title?: string;
      content?: string;
      referenceType?: string;
      referenceId?: number;
    }>,
  ): Promise<NotificationEntity[]> {
    if (data.length === 0) return [];
    return this.prisma.notification.createManyAndReturn({ data });
  }

  async findActiveUserIds(): Promise<number[]> {
    const users = await this.prisma.user.findMany({
      where: { status: UserStatus.ACTIVE },
      select: { id: true },
    });
    return users.map((u) => u.id);
  }
}
