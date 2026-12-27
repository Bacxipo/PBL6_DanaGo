import { ContentStatus } from '@prisma/client';
import { PrismaService } from '../../src/shared/database/prisma.service';
import { DiningRepository } from '../../src/modules/dining/repositories/dining.repository';
import { EventRepository } from '../../src/modules/event/repositories/event.repository';
import { LodgingRepository } from '../../src/modules/lodging/repositories/lodging.repository';
import { createUser } from '../utils/factories';
import { resetDb } from '../utils/prisma-test.helper';

describe('Catalog Repositories: Dining, Lodging, Event (integration)', () => {
  let prisma: PrismaService;
  let diningRepo: DiningRepository;
  let lodgingRepo: LodgingRepository;
  let eventRepo: EventRepository;

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    diningRepo = new DiningRepository(prisma);
    lodgingRepo = new LodgingRepository(prisma);
    eventRepo = new EventRepository(prisma);
  });

  beforeEach(async () => {
    await resetDb(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('DiningRepository CRUD và lọc theo status/district', async () => {
    const user = await createUser(prisma);
    const created = await diningRepo.create(
      {
        name: 'Bún chả cá 109',
        type: 'Quán ăn',
        address: '109 Nguyễn Chí Thanh',
        district: 'Hải Châu',
      } as any,
      user.id,
    );
    await diningRepo.updateStatus(created.id, ContentStatus.APPROVED);

    const list = await diningRepo.findAll({ status: ContentStatus.APPROVED, district: 'Hải Châu' });
    expect(list).toHaveLength(1);
    expect(list[0].name).toBe('Bún chả cá 109');
  });

  it('LodgingRepository tạo lodging kèm amenities và lọc', async () => {
    await prisma.amenity.createMany({
      data: [
        { id: 1, code: 'wifi', nameVi: 'Wifi', category: 'basic' },
        { id: 2, code: 'pool', nameVi: 'Hồ bơi', category: 'facility' },
      ],
    });
    const created = await lodgingRepo.create({
      name: 'Sea View Hotel',
      type: 'Hotel',
      district: 'Sơn Trà',
      pricePerNight: 500000,
      amenities: ['Wifi', 'Hồ bơi'],
    } as any);
    await lodgingRepo.updateStatus(created.id, ContentStatus.APPROVED);

    const found = await lodgingRepo.findById(created.id);
    expect(found?.amenities?.length).toBe(2);
  });

  it('EventRepository tạo event, duyệt và toggleFavorite', async () => {
    const user = await createUser(prisma);
    const event = await eventRepo.create(
      {
        name: 'DIFF 2026',
        startDate: '2026-06-01',
        endDate: '2026-07-01',
      } as any,
      user.id,
    );
    await eventRepo.updateStatus(event.id, ContentStatus.APPROVED);

    const fav = await eventRepo.toggleFavorite(event.id, user.id);
    expect(fav.favorited).toBe(true);
    const favs = await eventRepo.findAllFavoritesByUserId(user.id);
    expect(favs).toHaveLength(1);
  });
});
