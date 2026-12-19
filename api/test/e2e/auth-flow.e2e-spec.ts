import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../../src/shared/database/prisma.service';
import { createTestApp } from '../utils/app.helper';
import { resetDb } from '../utils/prisma-test.helper';

describe('Auth Flow (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    const setup = await createTestApp();
    app = setup.app;
    prisma = setup.module.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDb(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  it('register -> login -> /me -> change-password -> login với mật khẩu mới', async () => {
    const reg = await request(app.getHttpServer())
      .post('/identity/auth/register')
      .send({
        username: 'e2e_user',
        fullName: 'E2E User',
        email: 'e2e@test.local',
        password: 'password123',
      })
      .expect(201);

    const token = reg.body.accessToken as string;

    const me = await request(app.getHttpServer())
      .get('/identity/users/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(me.body.email).toBe('e2e@test.local');

    await request(app.getHttpServer())
      .patch('/identity/users/me/password')
      .set('Authorization', `Bearer ${token}`)
      .send({
        currentPassword: 'password123',
        newPassword: 'newpassword456',
        confirmPassword: 'newpassword456',
      })
      .expect(200);

    await request(app.getHttpServer())
      .post('/identity/auth/login')
      .send({ emailOrUsername: 'e2e@test.local', password: 'password123' })
      .expect(401);

    const loginNew = await request(app.getHttpServer())
      .post('/identity/auth/login')
      .send({ emailOrUsername: 'e2e@test.local', password: 'newpassword456' })
      .expect(201);
    expect(loginNew.body.accessToken).toBeDefined();
  });
});
