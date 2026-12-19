import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ContentStatus, UserRole } from '@prisma/client';
import request from 'supertest';
import { PrismaService } from '../../src/shared/database/prisma.service';
import { createTestApp } from '../utils/app.helper';
import { signTestToken } from '../utils/auth.helper';
import { createDestination, createUser } from '../utils/factories';
import { resetDb } from '../utils/prisma-test.helper';

describe('User Flows HTTP: Favorites, Notifications, Itineraries, Feed, AI (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let jwtService: JwtService;

  beforeAll(async () => {
    const setup = await createTestApp();
    app = setup.app;
    prisma = setup.module.get(PrismaService);
    jwtService = setup.module.get(JwtService);
  });

  beforeEach(async () => {
    await resetDb(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  it('Favorites yêu cầu đăng nhập và thêm/xóa địa điểm APPROVED', async () => {
    const dest = await createDestination(prisma, { status: ContentStatus.APPROVED });
    await request(app.getHttpServer()).post(`/favorites/${dest.id}`).expect(401);

    const user = await createUser(prisma);
    const token = signTestToken(jwtService, { sub: user.id, role: UserRole.USER });

    await request(app.getHttpServer())
      .post(`/favorites/${dest.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(201);

    const list = await request(app.getHttpServer())
      .get('/favorites')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(list.body).toHaveLength(1);

    await request(app.getHttpServer())
      .delete(`/favorites/${dest.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
  });

  it('Notifications, Itineraries và AI sessions trả 401 khi thiếu token và 200 khi hợp lệ', async () => {
    await request(app.getHttpServer()).get('/notifications/me').expect(401);
    await request(app.getHttpServer()).get('/ai/sessions').expect(401);

    const user = await createUser(prisma);
    const token = signTestToken(jwtService, { sub: user.id, role: UserRole.USER });

    await request(app.getHttpServer())
      .get('/notifications/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    await request(app.getHttpServer())
      .get('/ai/sessions')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    await request(app.getHttpServer())
      .get(`/itineraries/user/${user.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
  });
});
