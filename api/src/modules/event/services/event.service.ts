import { Injectable, NotFoundException } from '@nestjs/common';
import { EventRepository } from '../repositories/event.repository';
import { CreateEventDto } from '../dto/create-event.dto';
import { UpdateEventDto } from '../dto/update-event.dto';
import { UpdateEventStatusDto } from '../dto/update-event-status.dto';
import { EventNotFoundException } from '../exceptions/event-not-found.exception';
import { SupabaseStorageService } from '../../../shared/storage/supabase-storage.service';
import { ContentStatus, NotificationType } from '@prisma/client';
import { UserService } from '../../identity/services/user.service';
import { NotificationService } from '../../notification/services/notification.service';

@Injectable()
export class EventService {
  constructor(
    private readonly eventRepository: EventRepository,
    private readonly storageService: SupabaseStorageService,
    private readonly userService: UserService,
    private readonly notificationService: NotificationService,
  ) { }

  async createEvent(dto: CreateEventDto, userId?: number) {
    return this.eventRepository.create(dto, userId);
  }

  async getAllEvents(status?: ContentStatus, currentUserId?: number) {
    return this.eventRepository.findAll(status || ContentStatus.APPROVED, currentUserId);
  }

  async getEventById(id: number, currentUserId?: number) {
    const event = await this.eventRepository.findById(id, currentUserId);
    if (!event) {
      throw new EventNotFoundException(id);
    }
    return event;
  }

  async getFavoriteEvents(userId: number) {
    return this.eventRepository.findAllFavoritesByUserId(userId);
  }

  async updateEvent(id: number, dto: UpdateEventDto) {
    await this.getEventById(id);
    return this.eventRepository.update(id, dto);
  }

  async updateEventStatus(id: number, dto: UpdateEventStatusDto) {
    const existing = await this.getEventById(id);
    const updated = await this.eventRepository.updateStatus(id, dto.status);
    if (
      existing.status !== ContentStatus.APPROVED &&
      dto.status === ContentStatus.APPROVED
    ) {
      await this.broadcastEventApprovedNotification(updated);
    }
    return updated;
  }

  private formatDateVi(d: Date): string {
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  }

  private async broadcastEventApprovedNotification(event: {
    id: number;
    name: string;
    description: string | null;
    locationNote: string | null;
    startDate: Date;
    endDate: Date;
    destination?: { name: string } | null;
  }) {
    try {
      const userIds = await this.userService.findActiveUserIds();
      if (userIds.length === 0) return;

      const startStr = this.formatDateVi(new Date(event.startDate));
      const endStr = this.formatDateVi(new Date(event.endDate));
      const dateRange = startStr === endStr ? startStr : `${startStr} - ${endStr}`;
      const location =
        event.locationNote?.trim() ||
        event.destination?.name ||
        'Đà Nẵng';
      const title = `Sự kiện mới: ${event.name}`.slice(0, 150);
      const summary = event.description?.trim()
        ? ` ${event.description.trim().slice(0, 160)}`
        : '';
      const content = `Diễn ra ${dateRange} tại ${location}.${summary}`;

      await this.notificationService.createManyNotifications(
        userIds.map((userId) => ({
          userId,
          type: NotificationType.PROMOTION,
          title,
          content,
          referenceType: 'EVENT',
          referenceId: event.id,
        })),
      );
    } catch (err) {
      console.error('broadcastEventApprovedNotification error:', err);
    }
  }

  async deleteEvent(id: number) {
    await this.getEventById(id);
    await this.eventRepository.delete(id);
    return { message: `Đã xóa sự kiện ID ${id} thành công.` };
  }

  async toggleFavorite(eventId: number, userId: number) {
    await this.getEventById(eventId);
    return this.eventRepository.toggleFavorite(eventId, userId);
  }

  // --- Upload và xóa ảnh sự kiện (giống destination.service.ts) ---
  async uploadImages(
    eventId: number,
    files: Express.Multer.File[],
    userId?: number,
  ): Promise<{ id: number; imageUrl: string }[]> {
    await this.getEventById(eventId);

    const uploadedResults: { id: number; imageUrl: string }[] = [];
    for (const file of files) {
      const imageUrl = await this.storageService.uploadFile(
        file,
        'event_image',
        `event-${eventId}`,
      );
      const savedImg = await this.eventRepository.addImage(eventId, imageUrl, userId);
      uploadedResults.push({ id: savedImg.id, imageUrl: savedImg.imageUrl });
    }

    return uploadedResults;
  }

  async deleteImage(imageId: number): Promise<{ message: string }> {
    const image = await this.eventRepository.findImageById(imageId);
    if (!image) {
      throw new NotFoundException(`Không tìm thấy ảnh với ID ${imageId}`);
    }

    await this.storageService.deleteFileByUrl(image.imageUrl, 'event_image');
    await this.eventRepository.deleteImage(imageId);

    return { message: `Đã xóa ảnh ID ${imageId} thành công.` };
  }
}
