import { Test, TestingModule } from '@nestjs/testing';
import { FavoriteService } from '../../favorite/services/favorite.service';
import { UserService } from '../../identity/services/user.service';
import { ItineraryService } from '../../itinerary/services/itinerary.service';
import { ChatSessionNotFoundException } from '../exceptions/chat-session-not-found.exception';
import { AiRepository } from '../repositories/ai.repository';
import { AiService } from './ai.service';

describe('AiService', () => {
  let service: AiService;
  let aiRepository: Record<string, jest.Mock>;
  let userService: { findTravelProfile: jest.Mock };
  let itineraryService: { getRecentBudgets: jest.Mock };
  let favoriteService: { getRecentDestinationNames: jest.Mock };
  const originalFetch = global.fetch;

  beforeEach(async () => {
    aiRepository = {
      findSessionsByUserId: jest.fn(),
      findSessionById: jest.fn(),
      deleteSession: jest.fn(),
      createSession: jest.fn(),
      addMessage: jest.fn(),
    };
    userService = { findTravelProfile: jest.fn() };
    itineraryService = { getRecentBudgets: jest.fn().mockResolvedValue([3000000]) };
    favoriteService = { getRecentDestinationNames: jest.fn().mockResolvedValue(['Mỹ Khê']) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AiService,
        { provide: AiRepository, useValue: aiRepository },
        { provide: UserService, useValue: userService },
        { provide: ItineraryService, useValue: itineraryService },
        { provide: FavoriteService, useValue: favoriteService },
      ],
    }).compile();

    service = module.get(AiService);
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('getSessionDetail và deleteSession ném ChatSessionNotFoundException khi không tìm thấy', async () => {
    aiRepository.findSessionById.mockResolvedValue(null);
    await expect(service.getSessionDetail(1, 2)).rejects.toThrow(ChatSessionNotFoundException);

    aiRepository.deleteSession.mockResolvedValue(false);
    await expect(service.deleteSession(1, 2)).rejects.toThrow(ChatSessionNotFoundException);
  });

  it('sendMessage tạo session mới, gọi AI service và lưu câu trả lời', async () => {
    aiRepository.createSession.mockResolvedValue({ id: 77 });
    aiRepository.addMessage
      .mockResolvedValueOnce({ id: 1, sender: 'user', message: 'Gợi ý biển' })
      .mockResolvedValueOnce({ id: 2, sender: 'assistant', message: 'Bạn nên đi Mỹ Khê' });
    userService.findTravelProfile.mockResolvedValue({
      fullName: 'An',
      preferences: [{ category: { name: 'Biển đảo' } }],
    });

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ reply: 'Bạn nên đi Mỹ Khê', cards: [{ id: 1 }], plan: null, tool_traces: [] }),
    }) as any;

    const res = await service.sendMessage(1, { message: 'Gợi ý biển' });

    expect(res.sessionId).toBe(77);
    expect(res.cards).toEqual([{ id: 1 }]);
    expect(aiRepository.addMessage).toHaveBeenCalledWith(77, 'assistant', 'Bạn nên đi Mỹ Khê');
  });

  it('sendMessage fallback an toàn và không lưu thông báo lỗi vào DB khi AI service lỗi mạng', async () => {
    aiRepository.createSession.mockResolvedValue({ id: 88 });
    aiRepository.addMessage.mockResolvedValue({ id: 1, sender: 'user', message: 'Hi' });
    userService.findTravelProfile.mockResolvedValue(null);

    global.fetch = jest.fn().mockRejectedValue(new Error('ECONNREFUSED')) as any;

    const res = await service.sendMessage(1, { message: 'Hi' });
    expect(res.sessionId).toBe(88);
    expect(res.reply.message).toContain('Không thể kết nối Trợ lý AI');
    expect(aiRepository.addMessage).toHaveBeenCalledTimes(1);
    expect(aiRepository.addMessage).toHaveBeenCalledWith(88, 'user', 'Hi');
  });
});
