import { ContentStatus, NotificationType } from '@prisma/client';
import { DatabaseService } from '../../src/shared/database/database.service';
import { PrismaService } from '../../src/shared/database/prisma.service';
import { AiRepository } from '../../src/modules/ai/repositories/ai.repository';
import { FavoriteRepository } from '../../src/modules/favorite/repositories/favorite.repository';
import { NotificationRepository } from '../../src/modules/notification/repositories/notification.repository';
import { StatisticsRepository } from '../../src/modules/statistics/repositories/statistics.repository';
import { createDestination, createUser } from '../utils/factories';
import { resetDb } from '../utils/prisma-test.helper';

describe('Engagement Repositories & DatabaseService (integration)', () => {
  let prisma: PrismaService;
  let dbService: DatabaseService;
  let favoriteRepo: FavoriteRepository;
  let notificationRepo: NotificationRepository;
  let aiRepo: AiRepository;
  let statisticsRepo: StatisticsRepository;

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    dbService = new DatabaseService();
    dbService.onModuleInit();
    favoriteRepo = new FavoriteRepository(prisma);
    notificationRepo = new NotificationRepository(prisma);
    aiRepo = new AiRepository(prisma);
    statisticsRepo = new StatisticsRepository(prisma);
  });

  beforeEach(async () => {
    await resetDb(prisma);
  });

  afterAll(async () => {
    await dbService.onModuleDestroy();
    await prisma.$disconnect();
  });

  it('DatabaseService thực thi query SQL thô thành công', async () => {
    const res = await dbService.query('SELECT 1 AS ok');
    expect(res.rows[0].ok).toBe(1);
  });

  it('FavoriteRepository thêm, lấy danh sách và xóa yêu thích', async () => {
    const user = await createUser(prisma);
    const dest = await createDestination(prisma, { name: 'Ngũ Hành Sơn', status: ContentStatus.APPROVED });

    await favoriteRepo.add(user.id, dest.id);
    expect(await favoriteRepo.findRecentDestinationNames(user.id)).toEqual(['Ngũ Hành Sơn']);

    await favoriteRepo.remove(user.id, dest.id);
    expect(await favoriteRepo.findAllByUserId(user.id)).toHaveLength(0);
  });

  it('NotificationRepository tạo và đánh dấu đã đọc', async () => {
    const user = await createUser(prisma);
    const n = await notificationRepo.create({
      userId: user.id,
      type: NotificationType.SYSTEM,
      title: 'Test',
      content: 'Hello',
    });

    await notificationRepo.markAsRead(n.id);
    expect((await notificationRepo.findById(n.id))?.isRead).toBe(true);
  });

  it('AiRepository tạo session, thêm tin nhắn và xóa session', async () => {
    const user = await createUser(prisma);
    const session = await aiRepo.createSession(user.id, 'Hỏi đáp Đà Nẵng');
    await aiRepo.addMessage(session.id, 'user', 'Đi đâu?');

    const detail = await aiRepo.findSessionById(session.id, user.id);
    expect(detail?.messages).toHaveLength(1);
    expect(await aiRepo.deleteSession(session.id, user.id)).toBe(true);
  });

  it('StatisticsRepository đếm user mới theo mốc thời gian', async () => {
    await createUser(prisma);
    const count = await statisticsRepo.countNewUsersSince(new Date(Date.now() - 60_000));
    expect(count).toBe(1);
  });
});
