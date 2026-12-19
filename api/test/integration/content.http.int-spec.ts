import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ContentStatus, UserRole } from '@prisma/client';
import request from 'supertest';
import { PrismaService } from '../../src/shared/database/prisma.service';
import { createTestApp } from '../utils/app.helper';
import { signTestToken } from '../utils/auth.helper';
import { createDestination, createUser } from '../utils/factories';
import { resetDb } from '../utils/prisma-test.helper';

describe('Content & Admin HTTP (integration)', () => {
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

  it('GET /destinations/:id trả 404 khi không tồn tại và 200 khi có', async () => {
    await request(app.getHttpServer()).get('/destinations/99999').expect(404);

    const dest = await createDestination(prisma, { name: 'Cầu Rồng', status: ContentStatus.APPROVED });
    const res = await request(app.getHttpServer()).get(`/destinations/${dest.id}`).expect(200);
    expect(res.body.name).toBe('Cầu Rồng');
  });

  it('POST /destinations/categories yêu cầu ADMIN (403 với USER, 201 với ADMIN)', async () => {
    const user = await createUser(prisma, { role: UserRole.USER });
    const admin = await createUser(prisma, { role: UserRole.ADMIN });

    await request(app.getHttpServer())
      .post('/destinations/categories')
      .set('Authorization', `Bearer ${signTestToken(jwtService, { sub: user.id, role: UserRole.USER })}`)
      .send({ name: 'Biển' })
      .expect(403);

    const res = await request(app.getHttpServer())
      .post('/destinations/categories')
      .set('Authorization', `Bearer ${signTestToken(jwtService, { sub: admin.id, role: UserRole.ADMIN })}`)
      .send({ name: 'Biển' })
      .expect(201);

    expect(res.body.name).toBe('Biển');
  });

  it('GET /dinings, /lodgings, /events và /statistics/trends kiểm tra quyền và response', async () => {
    await request(app.getHttpServer()).get('/dinings').expect(200);
    await request(app.getHttpServer()).get('/lodgings').expect(200);
    await request(app.getHttpServer()).get('/events').expect(200);
    await request(app.getHttpServer()).get('/statistics/trends').expect(401);

    const admin = await createUser(prisma, { role: UserRole.ADMIN });
    const adminToken = signTestToken(jwtService, { sub: admin.id, role: UserRole.ADMIN });

    const stats = await request(app.getHttpServer())
      .get('/statistics/trends?days=30')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(stats.body.days).toBe(30);
  });
});
