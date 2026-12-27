import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ContentStatus, UserRole } from '@prisma/client';
import request from 'supertest';
import { PrismaService } from '../../src/shared/database/prisma.service';
import { createTestApp } from '../utils/app.helper';
import { signTestToken } from '../utils/auth.helper';
import { createUser } from '../utils/factories';
import { resetDb } from '../utils/prisma-test.helper';

describe('Admin Content & Statistics Flow (e2e)', () => {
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

  it('admin tạo category -> tạo destination -> duyệt APPROVED -> đặt nổi bật -> xem statistics', async () => {
    const admin = await createUser(prisma, { role: UserRole.ADMIN });
    await createUser(prisma, { role: UserRole.USER });
    const adminToken = signTestToken(jwtService, { sub: admin.id, role: UserRole.ADMIN });

    const cat = await request(app.getHttpServer())
      .post('/destinations/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Biển đảo' })
      .expect(201);

    const dest = await request(app.getHttpServer())
      .post('/destinations')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Bán đảo Sơn Trà',
        district: 'Sơn Trà',
        categoryId: cat.body.id,
      })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/destinations/${dest.body.id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: ContentStatus.APPROVED })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/destinations/${dest.body.id}/featured`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isFeatured: true })
      .expect(200);

    const featured = await request(app.getHttpServer()).get('/destinations/featured').expect(200);
    expect(featured.body.map((d: any) => d.id)).toContain(dest.body.id);

    const stats = await request(app.getHttpServer())
      .get('/statistics/trends?days=30')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(stats.body.newUsers).toBeGreaterThanOrEqual(1);
  });
});
