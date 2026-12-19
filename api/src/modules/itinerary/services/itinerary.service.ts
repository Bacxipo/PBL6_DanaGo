import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ItineraryRepository } from '../repositories/itinerary.repository';
import { CreateChecklistDto, UpdateChecklistDto, SaveFullItineraryDto } from '../dto/checklist.dto';
import { DestinationService } from '../../destination/services/destination.service';
import { LodgingService } from '../../lodging/services/lodging.service';
import { DiningService } from '../../dining/services/dining.service';
import { UserService } from '../../identity/services/user.service';

type Requester = { sub: number; role?: string };

const canManageAll = (user: Requester) => user.role === 'ADMIN' || user.role === 'STAFF';

@Injectable()
export class ItineraryService {
  constructor(
    private readonly itineraryRepository: ItineraryRepository,
    private readonly destinationService: DestinationService,
    private readonly lodgingService: LodgingService,
    private readonly diningService: DiningService,
    private readonly userService: UserService,
  ) { }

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

    const resolvedUserId = userId || (await this.userService.findFirstUserId()) || 1;
    const resolvedDays = await this.resolveDayReferences(dto.days);

    return this.itineraryRepository.saveFullItinerary({
      ...dto,
      id: databaseId,
      userId: resolvedUserId,
      days: resolvedDays,
    });
  }

  async getRecentBudgets(userId: number, limit = 3): Promise<number[]> {
    const list = await this.itineraryRepository.findByUserId(userId);
    return list
      .slice(0, limit)
      .map((it) => Number(it.budget || 0))
      .filter((b) => b >= 300000);
  }

  private async resolveDayReferences(days?: Record<string, any[]>) {
    if (!days || typeof days !== 'object') return days;
    const resolved: Record<string, any[]> = {};
    for (const [dayKey, activities] of Object.entries(days)) {
      if (!Array.isArray(activities)) {
        resolved[dayKey] = activities;
        continue;
      }
      resolved[dayKey] = await Promise.all(
        activities.map(async (act) => {
          const itemType = String(act.tag || act.type || act.itemType || 'attraction').toLowerCase();
          const rawType = String(act.type || act.itemType || '').toLowerCase();
          const rawLabel = String(act.label || act.tag || '').toLowerCase();

          const isLodgingType =
            Boolean(act.lodgingId) ||
            ['checkin', 'checkout', 'return', 'lodging'].includes(itemType) ||
            ['checkin', 'checkout', 'return', 'lodging'].includes(rawType) ||
            rawLabel.includes('khách sạn') ||
            rawLabel.includes('nhận phòng') ||
            rawLabel.includes('trả phòng');

          const isDiningType =
            !isLodgingType &&
            (Boolean(act.diningId) ||
              ['breakfast', 'lunch', 'dinner', 'meal', 'food', 'dining', 'cafe'].includes(itemType) ||
              ['breakfast', 'lunch', 'dinner', 'meal', 'food', 'dining', 'cafe'].includes(rawType) ||
              rawLabel.includes('bữa sáng') ||
              rawLabel.includes('bữa trưa') ||
              rawLabel.includes('bữa tối') ||
              rawLabel.includes('ẩm thực') ||
              rawLabel.includes('quán ăn') ||
              rawLabel.includes('nhà hàng') ||
              rawLabel.includes('cà phê'));

          let _resolvedLodgingId: number | null = null;
          let _resolvedDiningId: number | null = null;
          let _resolvedDestId: number | null = null;

          if (isLodgingType) {
            const loId = Number(act.lodgingId || act.placeId || act.id);
            if (Number.isInteger(loId) && loId > 0 && loId < 1000000000 && (await this.lodgingService.existsById(loId))) {
              _resolvedLodgingId = loId;
            }
          } else if (isDiningType) {
            const dinId = Number(act.diningId || act.placeId || act.id);
            if (Number.isInteger(dinId) && dinId > 0 && dinId < 1000000000 && (await this.diningService.existsById(dinId))) {
              _resolvedDiningId = dinId;
            }
          } else {
            const destId = Number(act.destinationId || act.placeId || act.id);
            if (Number.isInteger(destId) && destId > 0 && destId < 1000000000 && (await this.destinationService.existsById(destId))) {
              _resolvedDestId = destId;
            }
          }

          return { ...act, _resolvedLodgingId, _resolvedDiningId, _resolvedDestId };
        }),
      );
    }
    return resolved;
  }
}
