import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ContentStatus, FeedPostType, UserRole } from '@prisma/client';
import request from 'supertest';
import { PrismaService } from '../../src/shared/database/prisma.service';
import { createTestApp } from '../utils/app.helper';
import { signTestToken } from '../utils/auth.helper';
import { createUser } from '../utils/factories';
import { resetDb } from '../utils/prisma-test.helper';

describe('Feed Flow (e2e)', () => {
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

  it('đăng bài -> admin duyệt -> comment -> user xóa bài', async () => {
    const user = await createUser(prisma, { role: UserRole.USER });
    const admin = await createUser(prisma, { role: UserRole.ADMIN });
    const userToken = signTestToken(jwtService, { sub: user.id, role: UserRole.USER });
    const adminToken = signTestToken(jwtService, { sub: admin.id, role: UserRole.ADMIN });

    const created = await request(app.getHttpServer())
      .post('/feed/posts')
      .set('Authorization', `Bearer ${userToken}`)
      .field(
        'data',
        JSON.stringify({
          content: 'Check-in Cầu Rồng',
          postType: FeedPostType.NORMAL,
        }),
      )
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/feed/posts/${created.body.id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: ContentStatus.APPROVED })
      .expect(200);

    await request(app.getHttpServer())
      .post(`/feed/posts/${created.body.id}/comments`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ content: 'Ảnh đẹp quá' })
      .expect(201);

    await request(app.getHttpServer())
      .delete(`/feed/posts/${created.body.id}`)
      .set('Authorization', `Bearer ${userToken}`)
      .expect(200);
  });
});
