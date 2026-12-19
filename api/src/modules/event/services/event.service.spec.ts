import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ContentStatus, NotificationType } from '@prisma/client';
import { SupabaseStorageService } from '../../../shared/storage/supabase-storage.service';
import { UserService } from '../../identity/services/user.service';
import { NotificationService } from '../../notification/services/notification.service';
import { EventNotFoundException } from '../exceptions/event-not-found.exception';
import { EventRepository } from '../repositories/event.repository';
import { EventService } from './event.service';

describe('EventService', () => {
  let service: EventService;
  let eventRepository: Record<string, jest.Mock>;
  let storageService: { uploadFile: jest.Mock; deleteFileByUrl: jest.Mock };
  let userService: { findActiveUserIds: jest.Mock };
  let notificationService: { createManyNotifications: jest.Mock };

  const pendingEvent = {
    id: 1,
    name: 'Lễ hội pháo hoa',
    description: 'Sự kiện lớn',
    locationNote: 'Sông Hàn',
    startDate: new Date('2026-06-01'),
    endDate: new Date('2026-06-02'),
    status: ContentStatus.PENDING,
  };

  beforeEach(async () => {
    eventRepository = {
      create: jest.fn(),
      findAll: jest.fn().mockResolvedValue([]),
      findById: jest.fn(),
      findAllFavoritesByUserId: jest.fn(),
      update: jest.fn(),
      updateStatus: jest.fn(),
      delete: jest.fn(),
      toggleFavorite: jest.fn().mockResolvedValue({ isFavorited: true }),
      addImage: jest.fn().mockResolvedValue({ id: 1, imageUrl: 'https://cdn/e.jpg' }),
      findImageById: jest.fn(),
      deleteImage: jest.fn(),
    };
    storageService = {
      uploadFile: jest.fn().mockResolvedValue('https://cdn/e.jpg'),
      deleteFileByUrl: jest.fn().mockResolvedValue(true),
    };
    userService = { findActiveUserIds: jest.fn().mockResolvedValue([10, 11]) };
    notificationService = { createManyNotifications: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EventService,
        { provide: EventRepository, useValue: eventRepository },
        { provide: SupabaseStorageService, useValue: storageService },
        { provide: UserService, useValue: userService },
        { provide: NotificationService, useValue: notificationService },
      ],
    }).compile();

    service = module.get(EventService);
  });

  it('getEventById ném EventNotFoundException khi không tồn tại', async () => {
    eventRepository.findById.mockResolvedValueOnce(null);
    await expect(service.getEventById(99)).rejects.toThrow(EventNotFoundException);
  });

  it('updateEventStatus gửi thông báo hàng loạt khi chuyển từ PENDING sang APPROVED', async () => {
    eventRepository.findById.mockResolvedValueOnce(pendingEvent);
    eventRepository.updateStatus.mockResolvedValueOnce({ ...pendingEvent, status: ContentStatus.APPROVED });

    await service.updateEventStatus(1, { status: ContentStatus.APPROVED });

    expect(notificationService.createManyNotifications).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ userId: 10, type: NotificationType.PROMOTION, referenceId: 1 }),
        expect.objectContaining({ userId: 11, type: NotificationType.PROMOTION, referenceId: 1 }),
      ]),
    );
  });

  it('toggleFavorite và deleteImage kiểm tra tồn tại trước khi thao tác', async () => {
    eventRepository.findById.mockResolvedValueOnce(pendingEvent);
    await expect(service.toggleFavorite(1, 5)).resolves.toEqual({ isFavorited: true });

    eventRepository.findImageById.mockResolvedValueOnce(null);
    await expect(service.deleteImage(99)).rejects.toThrow(NotFoundException);
  });
});
