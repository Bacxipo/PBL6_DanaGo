import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../shared/database/prisma.service';
import { CreateChecklistDto, UpdateChecklistDto, SaveFullItineraryDto } from '../dto/checklist.dto';

@Injectable()
export class ItineraryRepository {
  constructor(private readonly prisma: PrismaService) { }

  async findByUserId(userId: number) {
    return this.prisma.itinerary.findMany({
      where: { userId },
      include: {
        items: {
          include: {
            destination: {
              include: {
                images: true,
              },
            },
            lodging: {
              include: {
                images: true,
              },
            },
            dining: {
              include: {
                images: true,
              },
            },
            checklists: true,
          },
          orderBy: { orderIndex: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findById(id: number) {
    return this.prisma.itinerary.findUnique({
      where: { id },
      include: {
        items: {
          include: {
            destination: {
              include: {
                images: true,
              },
            },
            lodging: {
              include: {
                images: true,
              },
            },
            dining: {
              include: {
                images: true,
              },
            },
            checklists: true,
          },
          orderBy: { orderIndex: 'asc' },
        },
      },
    });
  }

  // userId undefined = lấy tất cả (chỉ dành cho ADMIN/STAFF)
  async getAllChecklists(userId?: number) {
    return this.prisma.checklistItem.findMany({
      where: userId === undefined ? undefined : { itineraryItem: { itinerary: { userId } } },
      include: {
        itineraryItem: {
          include: {
            destination: { select: { id: true, name: true } },
            lodging: { select: { id: true, name: true } },
            dining: { select: { id: true, name: true } },
            itinerary: { select: { id: true, title: true } },
          },
        },
      },
      orderBy: { id: 'asc' },
    });
  }

  async findChecklistsByItinerary(itineraryId: number) {
    return this.prisma.checklistItem.findMany({
      where: {
        itineraryItem: {
          itineraryId,
        },
      },
      include: {
        itineraryItem: {
          include: {
            destination: { select: { id: true, name: true } },
            lodging: { select: { id: true, name: true } },
            dining: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { id: 'asc' },
    });
  }

  async findItemOwnerId(itineraryItemId: number): Promise<number | null> {
    const item = await this.prisma.itineraryItem.findUnique({
      where: { id: itineraryItemId },
      select: { itinerary: { select: { userId: true } } },
    });
    return item ? item.itinerary.userId : null;
  }

  async findChecklistOwnerId(checklistId: number): Promise<number | null> {
    const checklist = await this.prisma.checklistItem.findUnique({
      where: { id: checklistId },
      select: { itineraryItem: { select: { itinerary: { select: { userId: true } } } } },
    });
    return checklist ? checklist.itineraryItem.itinerary.userId : null;
  }

  async findChecklistsByItem(itineraryItemId: number) {
    return this.prisma.checklistItem.findMany({
      where: { itineraryItemId },
      orderBy: { id: 'asc' },
    });
  }

  async createChecklistItem(itineraryItemId: number, itemName: string, isChecked = false) {
    return this.prisma.checklistItem.create({
      data: {
        itineraryItemId,
        itemName,
        isChecked,
      },
    });
  }

  async updateChecklistItem(id: number, data: UpdateChecklistDto) {
    return this.prisma.checklistItem.update({
      where: { id },
      data: {
        ...(data.itemName !== undefined && { itemName: data.itemName }),
        ...(data.isChecked !== undefined && { isChecked: data.isChecked }),
      },
    });
  }

  async deleteChecklistItem(id: number) {
    return this.prisma.checklistItem.delete({
      where: { id },
    });
  }

  async deleteItinerary(id: number) {
    return this.prisma.itinerary.delete({
      where: { id },
    });
  }

  /**
   * Lưu toàn bộ lịch trình cùng danh sách hoạt động và checklist items vào Database
   */
  async saveFullItinerary(dto: SaveFullItineraryDto) {
    const userId = dto.userId!;

    // 2. Tạo hoặc cập nhật Itinerary
    let itineraryId = dto.id && !isNaN(Number(dto.id)) ? Number(dto.id) : null;
    let itinerary;

    if (itineraryId) {
      const existing = await this.prisma.itinerary.findUnique({ where: { id: itineraryId } });
      if (existing) {
        itinerary = await this.prisma.itinerary.update({
          where: { id: itineraryId },
          data: {
            title: dto.title,
            startDate: new Date(dto.startDate),
            endDate: new Date(dto.endDate),
            budget: dto.budget ? Number(dto.budget) : 0,
            description: dto.description || null,
            coverImg: dto.coverImg || null,
          },
        });
        // Xóa các items cũ để làm mới cấu trúc
        await this.prisma.itineraryItem.deleteMany({
          where: { itineraryId },
        });
      }
    }

    if (!itinerary) {
      itinerary = await this.prisma.itinerary.create({
        data: {
          userId,
          title: dto.title,
          startDate: new Date(dto.startDate),
          endDate: new Date(dto.endDate),
          budget: dto.budget ? Number(dto.budget) : 0,
          description: dto.description || null,
          coverImg: dto.coverImg || null,
        },
      });
      itineraryId = itinerary.id;
    }

    // 3. Duyệt qua từng ngày và từng hoạt động để tạo itineraryItem và checklistItem
    if (dto.days && typeof dto.days === 'object') {
      for (const [dayKey, activities] of Object.entries(dto.days)) {
        const dayIndex = parseInt(dayKey, 10) || 1;
        if (Array.isArray(activities)) {
          for (let orderIndex = 0; orderIndex < activities.length; orderIndex++) {
            const act = activities[orderIndex];
            const itemType = act.tag || act.type || act.itemType || 'attraction';

            const validDestId: number | null = act._resolvedDestId ?? null;
            const validLodgingId: bigint | null =
              act._resolvedLodgingId != null ? BigInt(act._resolvedLodgingId) : null;
            const validDiningId: bigint | null =
              act._resolvedDiningId != null ? BigInt(act._resolvedDiningId) : null;

            const createdItem = await this.prisma.itineraryItem.create({
              data: {
                itineraryId: itinerary.id,
                destinationId: validDestId,
                lodgingId: validLodgingId,
                diningId: validDiningId,
                dayIndex: dayIndex,
                orderIndex: orderIndex,
                budget: act.budget || act.priceEst ? Number(act.budget || act.priceEst) : 0,
                name: act.name || act.title || null,
                itemType: itemType,
                startTime: act.time || act.startTime || '08:00',
                endTime: act.endTime || act.end || '10:00',
                tag: act.tag || act.type || null,
                location: act.location || act.address || null,
                notes: act.note || act.notes || null,
              },
            });

            // Gán các checklist items nếu có
            if (Array.isArray(act.checklists) && act.checklists.length > 0) {
              for (const chk of act.checklists) {
                if (chk && chk.itemName && chk.itemName.trim()) {
                  await this.prisma.checklistItem.create({
                    data: {
                      itineraryItemId: createdItem.id,
                      itemName: chk.itemName.trim(),
                      isChecked: Boolean(chk.isChecked),
                    },
                  });
                }
              }
            }
          }
        }
      }
    }

    // Trả về itinerary kèm các items và checklists vừa tạo
    return this.prisma.itinerary.findUnique({
      where: { id: itinerary.id },
      include: {
        items: {
          include: {
            destination: {
              include: {
                images: true,
              },
            },
            lodging: {
              include: {
                images: true,
              },
            },
            dining: {
              include: {
                images: true,
              },
            },
            checklists: true,
          },
          orderBy: { orderIndex: 'asc' },
        },
      },
    });
  }
}
