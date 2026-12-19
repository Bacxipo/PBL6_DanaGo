import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UserRole } from '@prisma/client';
import request from 'supertest';
import { PrismaService } from '../../src/shared/database/prisma.service';
import { createTestApp } from '../utils/app.helper';
import { signTestToken } from '../utils/auth.helper';
import { createUser } from '../utils/factories';
import { resetDb } from '../utils/prisma-test.helper';

describe('AI Chat Flow (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let jwtService: JwtService;
  const originalFetch = global.fetch;

  beforeAll(async () => {
    const setup = await createTestApp();
    app = setup.app;
    prisma = setup.module.get(PrismaService);
    jwtService = setup.module.get(JwtService);
  });

  beforeEach(async () => {
    await resetDb(prisma);
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  afterAll(async () => {
    await app.close();
  });

  it('gửi tin nhắn chat AI (mock ai_service) -> lưu session -> lấy lịch sử session', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        reply: 'Gợi ý bạn đi biển Mỹ Khê buổi sáng.',
        cards: [],
        plan: null,
        tool_traces: [],
      }),
    }) as any;

    const user = await createUser(prisma, { role: UserRole.USER });
    const token = signTestToken(jwtService, { sub: user.id, role: UserRole.USER });

    const chatRes = await request(app.getHttpServer())
      .post('/ai/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ message: 'Đà Nẵng đi đâu chơi?' })
      .expect(201);

    expect(chatRes.body.sessionId).toBeDefined();

    const detail = await request(app.getHttpServer())
      .get(`/ai/sessions/${chatRes.body.sessionId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(detail.body.messages).toHaveLength(2);
  });
});
