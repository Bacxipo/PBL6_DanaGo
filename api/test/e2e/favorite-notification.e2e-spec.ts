import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ContentStatus, UserRole } from '@prisma/client';
import request from 'supertest';
import { PrismaService } from '../../src/shared/database/prisma.service';
import { createTestApp } from '../utils/app.helper';
import { signTestToken } from '../utils/auth.helper';
import { createDestination, createUser } from '../utils/factories';
import { resetDb } from '../utils/prisma-test.helper';

describe('Favorite & Notification Flow (e2e)', () => {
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

  it('follow user -> nhận notification -> đánh dấu đọc và lưu destination yêu thích', async () => {
    const u1 = await createUser(prisma, { role: UserRole.USER });
    const u2 = await createUser(prisma, { role: UserRole.USER });
    const dest = await createDestination(prisma, { status: ContentStatus.APPROVED });

    const t1 = signTestToken(jwtService, { sub: u1.id, role: UserRole.USER });
    const t2 = signTestToken(jwtService, { sub: u2.id, role: UserRole.USER });

    await request(app.getHttpServer())
      .post(`/favorites/${dest.id}`)
      .set('Authorization', `Bearer ${t1}`)
      .expect(201);

    await request(app.getHttpServer())
      .post(`/identity/users/${u2.id}/follow`)
      .set('Authorization', `Bearer ${t1}`)
      .expect(201);

    const notifs = await request(app.getHttpServer())
      .get('/notifications/me')
      .set('Authorization', `Bearer ${t2}`)
      .expect(200);
    expect(notifs.body.length).toBeGreaterThanOrEqual(1);

    await request(app.getHttpServer())
      .patch(`/notifications/${notifs.body[0].id}/read`)
      .set('Authorization', `Bearer ${t2}`)
      .expect(200);
  });
});
