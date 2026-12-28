import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { NotificationType } from '@prisma/client';
import { NotificationRepository } from '../repositories/notification.repository';
import { NotificationService } from './notification.service';
import { NotificationGateway } from '../gateways/notification.gateway';

describe('NotificationService', () => {
  let service: NotificationService;
  let notificationRepository: Record<string, jest.Mock>;
  let notificationGateway: { emitToUser: jest.Mock };

  const notif = {
    id: 1,
    userId: 10,
    type: NotificationType.SYSTEM,
    title: 'Hi',
    content: 'Body',
    referenceType: null,
    referenceId: null,
    isRead: false,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
  };

  beforeEach(async () => {
    notificationRepository = {
      findByUserId: jest.fn().mockResolvedValue([notif]),
      findById: jest.fn(),
      markAsRead: jest.fn().mockResolvedValue({ ...notif, isRead: true }),
      markAllAsRead: jest.fn().mockResolvedValue({ count: 2 }),
      deleteNotification: jest.fn().mockResolvedValue({ deleted: true }),
      create: jest.fn(),
      createMany: jest.fn(),
      findActiveUserIds: jest.fn(),
    };
    notificationGateway = { emitToUser: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationService,
        { provide: NotificationRepository, useValue: notificationRepository },
        { provide: NotificationGateway, useValue: notificationGateway },
      ],
    }).compile();

    service = module.get(NotificationService);
  });

  it('assertSelfOrAdmin chặn user khác nhưng cho phép chính chủ và ADMIN', () => {
    expect(() => service.assertSelfOrAdmin(10, { sub: 11, role: 'USER' })).toThrow(ForbiddenException);
    expect(() => service.assertSelfOrAdmin(10, { sub: 10, role: 'USER' })).not.toThrow();
    expect(() => service.assertSelfOrAdmin(10, { sub: 11, role: 'ADMIN' })).not.toThrow();
  });

  it('markAsRead và deleteNotification ném NotFoundException / ForbiddenException khi cần', async () => {
    notificationRepository.findById.mockResolvedValueOnce(null);
    await expect(service.markAsRead(99, { sub: 10 })).rejects.toThrow(NotFoundException);

    notificationRepository.findById.mockResolvedValueOnce(notif);
    await expect(service.deleteNotification(1, { sub: 99, role: 'USER' })).rejects.toThrow(ForbiddenException);

    notificationRepository.findById.mockResolvedValueOnce(notif);
    const updated = await service.markAsRead(1, { sub: 10 });
    expect(updated.isRead).toBe(true);
  });

  it('createNotification và createManyNotifications đẩy realtime qua NotificationGateway', async () => {
    notificationRepository.create.mockResolvedValueOnce(notif);
    await service.createNotification({ userId: 10, type: NotificationType.SYSTEM, title: 'Hi', content: 'Body' });
    expect(notificationGateway.emitToUser).toHaveBeenCalledWith(
      10,
      expect.objectContaining({ id: 1, type: NotificationType.SYSTEM, title: 'Hi', content: 'Body', isRead: false }),
    );

    notificationRepository.createMany.mockResolvedValueOnce([
      notif,
      { ...notif, id: 2, userId: 11 },
    ]);
    const res = await service.createManyNotifications([
      { userId: 10, type: NotificationType.SYSTEM, title: 'Hi', content: 'Body' },
      { userId: 11, type: NotificationType.SYSTEM, title: 'Hi', content: 'Body' },
    ]);
    expect(res).toEqual({ count: 2 });
    expect(notificationGateway.emitToUser).toHaveBeenCalledTimes(3);
  });

  it('broadcastToAllActiveUsers trả count: 0 khi không có user active và gửi hàng loạt khi có user', async () => {
    notificationRepository.findActiveUserIds.mockResolvedValueOnce([]);
    await expect(
      service.broadcastToAllActiveUsers({ title: 'Bảo trì', content: 'Hệ thống bảo trì lúc 23h' }),
    ).resolves.toEqual({ count: 0 });
    expect(notificationRepository.createMany).not.toHaveBeenCalled();

    notificationRepository.findActiveUserIds.mockResolvedValueOnce([10, 11]);
    notificationRepository.createMany.mockResolvedValueOnce([
      notif,
      { ...notif, id: 2, userId: 11 },
    ]);
    const result = await service.broadcastToAllActiveUsers({
      title: '  Thông báo chung  ',
      content: '  Nội dung mới  ',
      type: NotificationType.PROMOTION,
    });
    expect(result).toEqual({ count: 2 });
    expect(notificationRepository.createMany).toHaveBeenCalledWith([
      { userId: 10, type: NotificationType.PROMOTION, title: 'Thông báo chung', content: 'Nội dung mới' },
      { userId: 11, type: NotificationType.PROMOTION, title: 'Thông báo chung', content: 'Nội dung mới' },
    ]);
    expect(notificationGateway.emitToUser).toHaveBeenCalledTimes(2);
  });
});
