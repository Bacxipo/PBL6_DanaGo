import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { AiRepository } from '../repositories/ai.repository';
import { SendChatMessageDto, GenerateItineraryAiDto } from '../dto/chat-ai.dto';
import { ChatSessionNotFoundException } from '../exceptions/chat-session-not-found.exception';
import { UserService } from '../../identity/services/user.service';
import { ItineraryService } from '../../itinerary/services/itinerary.service';
import { FavoriteService } from '../../favorite/services/favorite.service';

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
export class AiService {
  constructor(
    private readonly aiRepository: AiRepository,
    private readonly userService: UserService,
    private readonly itineraryService: ItineraryService,
    private readonly favoriteService: FavoriteService,
  ) { }

  private getAiServiceUrls(): string[] {
    return [
      process.env.AI_SERVICE_URL,
      'http://localhost:8000',
      'http://host.docker.internal:8000',
    ].filter(Boolean) as string[];
  }

  private async postToAiService(path: string, body: Record<string, any>): Promise<any> {
    const urls = this.getAiServiceUrls();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    if (process.env.DANAGO_API_KEY) {
      headers['X-API-Key'] = process.env.DANAGO_API_KEY;
    }

    let lastError = 'AI Service chưa phản hồi';
    for (const base of urls) {
      try {
        const res = await fetch(`${base.replace(/\/$/, '')}${path}`, {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
        });
        if (res.ok) {
          return await res.json();
        }
        const errData = await res.json().catch(() => ({}));
        lastError = errData?.detail || `HTTP ${res.status}`;
        if (res.status >= 400 && res.status !== 404) {
          break;
        }
      } catch (err: any) {
        lastError = err?.message || String(err);
      }
    }
    throw new ServiceUnavailableException(`Không thể kết nối Trợ lý AI: ${lastError}`);
  }

  async getUserSessions(userId: number) {
    return this.aiRepository.findSessionsByUserId(userId);
  }

  async getSessionDetail(sessionId: number, userId: number) {
    const session = await this.aiRepository.findSessionById(sessionId, userId);
    if (!session) {
      throw new ChatSessionNotFoundException(sessionId);
    }
    return session;
  }

  async deleteSession(sessionId: number, userId: number) {
    const ok = await this.aiRepository.deleteSession(sessionId, userId);
    if (!ok) {
      throw new ChatSessionNotFoundException(sessionId);
    }
    return { message: 'Đã xóa cuộc trò chuyện.' };
  }

  async sendMessage(userId: number, dto: SendChatMessageDto) {
    let targetSessionId: number;
    let historyMessages: { role: string; content: string }[] = [];

    if (!dto.sessionId) {
      const cleanTitle = dto.message.trim().slice(0, 50) + (dto.message.trim().length > 50 ? '...' : '');
      const newSession = await this.aiRepository.createSession(userId, cleanTitle);
      targetSessionId = newSession.id;
    } else {
      const existingSession = await this.getSessionDetail(dto.sessionId, userId);
      targetSessionId = existingSession.id;
      historyMessages = (existingSession.messages || []).slice(-8).map((m) => ({
        role: m.sender === 'assistant' ? 'assistant' : 'user',
        content: m.message,
      }));
    }

    // 1. Lưu câu hỏi của User đã đăng nhập
    await this.aiRepository.addMessage(targetSessionId, 'user', dto.message);

    // 2. Nạp hồ sơ sở thích của User và gọi sang Python AI Service (Modal Qwen-v6 + Tools)
    const userProfile = await this.getUserTravelProfile(userId);

    let assistantReply = '';
    let cards: any[] = [];
    let plan: any = null;
    let toolTraces: any[] = [];

    try {
      const aiData = await this.postToAiService('/chat', {
        message: dto.message,
        history: historyMessages,
        user_profile: userProfile,
      });
      assistantReply = aiData?.reply || 'Dạ, mình sẵn sàng hỗ trợ chuyến đi Đà Nẵng - Quảng Nam của bạn!';
      cards = Array.isArray(aiData?.cards) ? aiData.cards : [];
      plan = aiData?.plan || null;
      toolTraces = Array.isArray(aiData?.tool_traces) ? aiData.tool_traces : [];
    } catch (err: any) {
      // Không lưu thông báo lỗi kết nối vào DB để tránh làm nhiễu lịch sử chat
      const fallbackMessage =
        err?.message ||
        'Trợ lý AI hiện đang tạm nghỉ hoặc đang khởi động GPU trên Modal. Bạn vui lòng thử gửi lại sau vài giây nhé!';
      return {
        sessionId: targetSessionId,
        reply: {
          id: 0,
          sessionId: targetSessionId,
          sender: 'assistant',
          message: fallbackMessage,
          createdAt: new Date(),
        },
        cards: [],
        plan: null,
        toolTraces: [],
      };
    }

    // 3. Lưu câu trả lời của AI Assistant vào Database
    const savedReply = await this.aiRepository.addMessage(targetSessionId, 'assistant', assistantReply);

    return {
      sessionId: targetSessionId,
      reply: savedReply,
      cards,
      plan,
      toolTraces,
    };
  }

  async generateItinerary(userId: number, dto: GenerateItineraryAiDto) {
    const chatRes = await this.sendMessage(userId, {
      message: `${dto.prompt} (${dto.days || 3} ngày)`,
    });
    return {
      sessionId: chatRes.sessionId,
      reply: chatRes.reply,
      plan: chatRes.plan,
      cards: chatRes.cards,
    };
  }

  private async getUserTravelProfile(userId: number) {
    const [user, budgets, favoritePlaces] = await Promise.all([
      this.userService.findTravelProfile(userId),
      this.itineraryService.getRecentBudgets(userId, 3),
      this.favoriteService.getRecentDestinationNames(userId, 5),
    ]);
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
      favorite_places: favoritePlaces,
    };
  }
}
