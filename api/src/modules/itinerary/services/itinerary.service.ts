import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ItineraryRepository } from '../repositories/itinerary.repository';
import { CreateChecklistDto, UpdateChecklistDto, SaveFullItineraryDto } from '../dto/checklist.dto';

type Requester = { sub: number; role?: string };

const canManageAll = (user: Requester) => user.role === 'ADMIN' || user.role === 'STAFF';

@Injectable()
export class ItineraryService {
  constructor(private readonly itineraryRepository: ItineraryRepository) { }

  async getUserItineraries(userId: number, user: Requester) {
    if (userId !== Number(user.sub) && !canManageAll(user)) {
      throw new ForbiddenException('Bạn chỉ được xem lịch trình của chính mình.');
    }
    return this.itineraryRepository.findByUserId(userId);
  }

  async getItineraryById(id: number, user: Requester) {
    const itinerary = await this.itineraryRepository.findById(id);
    if (!itinerary) {
      throw new NotFoundException(`Lịch trình #${id} không tồn tại`);
    }
    if (itinerary.userId !== Number(user.sub) && !canManageAll(user)) {
      throw new ForbiddenException('Bạn không có quyền xem lịch trình này.');
    }
    return itinerary;
  }

  // USER chỉ thấy checklist trong lịch trình của mình; ADMIN/STAFF thấy tất cả
  async getAllChecklists(user: Requester) {
    return this.itineraryRepository.getAllChecklists(
      canManageAll(user) ? undefined : Number(user.sub),
    );
  }

  async getChecklistsByItinerary(itineraryId: number, user: Requester) {
    await this.getItineraryById(itineraryId, user);
    return this.itineraryRepository.findChecklistsByItinerary(itineraryId);
  }

  async getChecklistsByItem(itemId: number, user: Requester) {
    await this.assertItemOwner(itemId, user);
    return this.itineraryRepository.findChecklistsByItem(itemId);
  }

  async createChecklistItem(itemId: number, dto: CreateChecklistDto, user: Requester) {
    await this.assertItemOwner(itemId, user);
    return this.itineraryRepository.createChecklistItem(
      itemId,
      dto.itemName,
      dto.isChecked ?? false,
    );
  }

  async updateChecklistItem(id: number, dto: UpdateChecklistDto, user: Requester) {
    await this.assertChecklistOwner(id, user);
    return this.itineraryRepository.updateChecklistItem(id, dto);
  }

  async deleteChecklistItem(id: number, user: Requester) {
    await this.assertChecklistOwner(id, user);
    return this.itineraryRepository.deleteChecklistItem(id);
  }

  private async assertItemOwner(itemId: number, user: Requester) {
    const ownerId = await this.itineraryRepository.findItemOwnerId(itemId);
    if (ownerId === null) {
      throw new NotFoundException(`Hoạt động #${itemId} không tồn tại`);
    }
    if (ownerId !== Number(user.sub) && !canManageAll(user)) {
      throw new ForbiddenException('Bạn không có quyền sửa lịch trình này.');
    }
  }

  private async assertChecklistOwner(id: number, user: Requester) {
    const ownerId = await this.itineraryRepository.findChecklistOwnerId(id);
    if (ownerId === null) {
      throw new NotFoundException(`Mục checklist #${id} không tồn tại`);
    }
    if (ownerId !== Number(user.sub) && !canManageAll(user)) {
      throw new ForbiddenException('Bạn không có quyền sửa lịch trình này.');
    }
  }

  async deleteItinerary(id: number, user: Requester) {
    await this.getItineraryById(id, user);
    return this.itineraryRepository.deleteItinerary(id);
  }

  // Luôn gán lịch trình cho người đang đăng nhập (bỏ qua userId client gửi lên)
  async saveFullItinerary(dto: SaveFullItineraryDto, userId: number) {
    const candidate = Number(dto.id);

    const databaseId =
      Number.isInteger(candidate) &&
        candidate > 0 &&
        candidate <= 2147483647
        ? candidate
        : undefined;

    if (databaseId) {
      const existing = await this.itineraryRepository.findById(databaseId);

      if (!existing) {
        throw new NotFoundException('Lịch trình không tồn tại.');
      }

      if (existing.userId !== userId) {
        throw new ForbiddenException('Bạn không có quyền sửa lịch trình này.');
      }
    }

    return this.itineraryRepository.saveFullItinerary({
      ...dto,
      id: databaseId,
      userId,
    });
  }
}
