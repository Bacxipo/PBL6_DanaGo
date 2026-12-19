import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/database/prisma.service';

const CATEGORY_TO_INTEREST: Record<string, string> = {
  biển: 'Biển & đảo',
  đảo: 'Biển & đảo',
  'ẩm thực': 'Ẩm thực',
  cafe: 'Ẩm thực',
  'cà phê': 'Ẩm thực',
  'di tích': 'Văn hóa & lịch sử',
  'văn hóa': 'Văn hóa & lịch sử',
  'lịch sử': 'Văn hóa & lịch sử',
  'tâm linh': 'Văn hóa & lịch sử',
  trekking: 'Thiên nhiên & khám phá',
  'thiên nhiên': 'Thiên nhiên & khám phá',
  'sinh thái': 'Thiên nhiên & khám phá',
  'vui chơi': 'Vui chơi & check-in',
  'check-in': 'Vui chơi & check-in',
  'giải trí': 'Vui chơi & check-in',
};

@Injectable()
export class AiRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createSession(userId: number, title?: string) {
    return this.prisma.chatSession.create({
      data: {
        userId,
        title: title || 'Trò chuyện mới',
      },
    });
  }

  async findSessionsByUserId(userId: number) {
    return this.prisma.chatSession.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      include: {
        messages: {
          take: 1,
          orderBy: { createdAt: 'desc' },
        },
      },
    });
  }

  async findSessionById(id: number, userId: number) {
    return this.prisma.chatSession.findFirst({
      where: { id, userId },
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
        },
      },
    });
  }

  async deleteSession(id: number, userId: number) {
    const existing = await this.prisma.chatSession.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!existing) return false;
    await this.prisma.chatSession.delete({ where: { id } });
    return true;
  }

  async addMessage(sessionId: number, sender: 'user' | 'assistant', message: string) {
    const chatMsg = await this.prisma.chatMessage.create({
      data: {
        sessionId,
        sender,
        message,
      },
    });

    await this.prisma.chatSession.update({
      where: { id: sessionId },
      data: { updatedAt: new Date() },
    });

    return chatMsg;
  }

  async getUserTravelProfile(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        preferences: {
          include: { category: true },
        },
        itineraries: {
          take: 3,
          orderBy: { createdAt: 'desc' },
          select: {
            title: true,
            budget: true,
          },
        },
        favorites: {
          take: 5,
          orderBy: { createdAt: 'desc' },
          include: {
            destination: {
              select: { name: true, district: true },
            },
          },
        },
      },
    });

    if (!user) return null;

    const mappedInterests = new Set<string>();
    for (const pref of user.preferences || []) {
      const catName = (pref.category?.name || '').toLowerCase();
      for (const [kw, interest] of Object.entries(CATEGORY_TO_INTEREST)) {
        if (catName.includes(kw)) {
          mappedInterests.add(interest);
        }
      }
    }

    const budgets = (user.itineraries || [])
      .map((it) => Number(it.budget || 0))
      .filter((b) => b >= 300000);
    const avgBudget =
      budgets.length > 0
        ? Math.round(budgets.reduce((a, b) => a + b, 0) / budgets.length)
        : 2500000;

    return {
      user_name: user.fullName,
      interests:
        mappedInterests.size > 0
          ? Array.from(mappedInterests)
          : ['Biển & đảo', 'Ẩm thực', 'Văn hóa & lịch sử'],
      typical_budget_pp: avgBudget,
      favorite_places: (user.favorites || [])
        .map((f) => f.destination?.name)
        .filter(Boolean),
    };
  }
}
