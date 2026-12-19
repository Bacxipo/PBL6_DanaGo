import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ContentStatus, UserRole } from '@prisma/client';
import request from 'supertest';
import { PrismaService } from '../../src/shared/database/prisma.service';
import { createTestApp } from '../utils/app.helper';
import { signTestToken } from '../utils/auth.helper';
import { createDestination, createUser } from '../utils/factories';
import { resetDb } from '../utils/prisma-test.helper';

describe('Itinerary Flow (e2e)', () => {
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

  it('tạo lịch trình -> thêm checklist -> đánh dấu hoàn thành -> xem lại', async () => {
    const user = await createUser(prisma, { role: UserRole.USER });
    const dest = await createDestination(prisma, { status: ContentStatus.APPROVED });
    const token = signTestToken(jwtService, { sub: user.id, role: UserRole.USER });

    const saved = await request(app.getHttpServer())
      .post('/itineraries/save-full')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Đà Nẵng cuối tuần',
        startDate: '2026-07-01',
        endDate: '2026-07-02',
        budget: 2000000,
        days: {
          '1': [{ title: 'Mỹ Khê', destinationId: dest.id, time: '08:00' }],
        },
      })
      .expect(201);

    const detail = await request(app.getHttpServer())
      .get(`/itineraries/${saved.body.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const itemId = detail.body.items[0].id;

    const checklist = await request(app.getHttpServer())
      .post(`/itineraries/items/${itemId}/checklists`)
      .set('Authorization', `Bearer ${token}`)
      .send({ itemName: 'Kính râm', isChecked: false })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/itineraries/checklists/${checklist.body.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ isChecked: true })
      .expect(200);
  });
});
