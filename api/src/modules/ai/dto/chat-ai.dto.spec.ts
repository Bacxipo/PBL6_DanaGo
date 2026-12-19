import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { GenerateItineraryAiDto, SendChatMessageDto } from './chat-ai.dto';

describe('Chat AI DTO validation', () => {
  it('SendChatMessageDto yêu cầu message không rỗng', async () => {
    const invalid = plainToInstance(SendChatMessageDto, { message: '' });
    expect((await validate(invalid)).map((e) => e.property)).toContain('message');

    const valid = plainToInstance(SendChatMessageDto, { sessionId: 1, message: 'Gợi ý quán ăn' });
    expect(await validate(valid)).toHaveLength(0);
  });

  it('GenerateItineraryAiDto yêu cầu prompt không rỗng', async () => {
    const invalid = plainToInstance(GenerateItineraryAiDto, { prompt: '', days: 'bad' });
    const fields = (await validate(invalid)).map((e) => e.property);
    expect(fields).toEqual(expect.arrayContaining(['prompt', 'days']));
  });
});
