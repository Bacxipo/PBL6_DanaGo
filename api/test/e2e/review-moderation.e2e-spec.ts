import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ContentStatus, UserRole } from '@prisma/client';
import request from 'supertest';
import { PrismaService } from '../../src/shared/database/prisma.service';
import { createTestApp } from '../utils/app.helper';
import { signTestToken } from '../utils/auth.helper';
import { createDestination, createUser } from '../utils/factories';
import { resetDb } from '../utils/prisma-test.helper';

describe('Review Moderation Flow (e2e)', () => {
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

  it('user tạo review (APPROVED) -> admin từ chối (ẩn public) -> admin duyệt lại (hiện public)', async () => {
    const user = await createUser(prisma, { role: UserRole.USER });
    const admin = await createUser(prisma, { role: UserRole.ADMIN });
    const dest = await createDestination(prisma, { status: ContentStatus.APPROVED });

    const userToken = signTestToken(jwtService, { sub: user.id, role: UserRole.USER });
    const adminToken = signTestToken(jwtService, { sub: admin.id, role: UserRole.ADMIN });

    const created = await request(app.getHttpServer())
      .post('/community/reviews')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ destinationId: dest.id, rating: 5, comment: 'Rất đẹp' })
      .expect(201);

    const initialList = await request(app.getHttpServer())
      .get(`/community/reviews/destination/${dest.id}`)
      .expect(200);
    expect(initialList.body).toHaveLength(1);

    await request(app.getHttpServer())
      .patch(`/community/reviews/${created.body.id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: ContentStatus.REJECTED })
      .expect(200);

    const afterReject = await request(app.getHttpServer())
      .get(`/community/reviews/destination/${dest.id}`)
      .expect(200);
    expect(afterReject.body).toHaveLength(0);

    await request(app.getHttpServer())
      .patch(`/community/reviews/${created.body.id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: ContentStatus.APPROVED })
      .expect(200);

    const afterApprove = await request(app.getHttpServer())
      .get(`/community/reviews/destination/${dest.id}`)
      .expect(200);
    expect(afterApprove.body).toHaveLength(1);
    expect(afterApprove.body[0].comment).toBe('Rất đẹp');
  });
});
