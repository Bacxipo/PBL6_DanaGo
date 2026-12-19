import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UserRole } from '@prisma/client';
import request from 'supertest';
import { PrismaService } from '../../src/shared/database/prisma.service';
import { createTestApp } from '../utils/app.helper';
import { signTestToken } from '../utils/auth.helper';
import { createUser } from '../utils/factories';
import { resetDb } from '../utils/prisma-test.helper';

describe('Identity HTTP (integration)', () => {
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

  it('POST /identity/auth/register trả 400 khi body sai ValidationPipe và 201 khi hợp lệ', async () => {
    await request(app.getHttpServer())
      .post('/identity/auth/register')
      .send({ email: 'bad', unknownField: 1 })
      .expect(400);

    const res = await request(app.getHttpServer())
      .post('/identity/auth/register')
      .send({
        username: 'newuser1',
        fullName: 'New User',
        email: 'newuser1@test.local',
        password: 'password123',
      })
      .expect(201);

    expect(res.body.accessToken).toBeDefined();
    expect(res.body.user.email).toBe('newuser1@test.local');
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  it('GET /identity/users/me trả 401 khi thiếu token và 200 khi có token', async () => {
    await request(app.getHttpServer()).get('/identity/users/me').expect(401);

    const user = await createUser(prisma, { role: UserRole.USER });
    const token = signTestToken(jwtService, { sub: user.id, role: UserRole.USER });

    const res = await request(app.getHttpServer())
      .get('/identity/users/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(res.body.id).toBe(user.id);
  });

  it('GET /identity/users chỉ cho phép ADMIN (403 với USER, 200 với ADMIN)', async () => {
    const normalUser = await createUser(prisma, { role: UserRole.USER });
    const adminUser = await createUser(prisma, { role: UserRole.ADMIN });

    const userToken = signTestToken(jwtService, { sub: normalUser.id, role: UserRole.USER });
    const adminToken = signTestToken(jwtService, { sub: adminUser.id, role: UserRole.ADMIN });

    await request(app.getHttpServer())
      .get('/identity/users')
      .set('Authorization', `Bearer ${userToken}`)
      .expect(403);

    const res = await request(app.getHttpServer())
      .get('/identity/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThanOrEqual(2);
  });
});
