import { PrismaService } from '../../src/shared/database/prisma.service';
import { ItineraryRepository } from '../../src/modules/itinerary/repositories/itinerary.repository';
import { createDestination, createUser } from '../utils/factories';
import { resetDb } from '../utils/prisma-test.helper';

describe('ItineraryRepository (integration)', () => {
  let prisma: PrismaService;
  let repository: ItineraryRepository;

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    repository = new ItineraryRepository(prisma);
  });

  beforeEach(async () => {
    await resetDb(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('saveFullItinerary lưu lịch trình kèm ngày/hoạt động và thao tác checklist', async () => {
    const user = await createUser(prisma);
    const dest = await createDestination(prisma);

    const saved = await repository.saveFullItinerary({
      userId: user.id,
      title: 'Đà Nẵng 2N1Đ',
      startDate: '2026-06-01',
      endDate: '2026-06-02',
      budget: 2500000,
      days: {
        '1': [
          {
            title: 'Tham quan Mỹ Khê',
            time: '08:00',
            _resolvedDestId: dest.id,
            _resolvedDiningId: null,
            _resolvedLodgingId: null,
          },
        ],
      },
    } as any);

    expect(saved).not.toBeNull();
    const found = await repository.findById(saved!.id);
    expect(found).not.toBeNull();
    expect(found!.items).toHaveLength(1);

    const itemId = found!.items[0].id;
    expect(await repository.findItemOwnerId(itemId)).toBe(user.id);

    const checklist = await repository.createChecklistItem(itemId, 'Kem chống nắng', false);
    expect(await repository.findChecklistOwnerId(checklist.id)).toBe(user.id);

    const updated = await repository.updateChecklistItem(checklist.id, { isChecked: true });
    expect(updated.isChecked).toBe(true);

    await repository.deleteItinerary(saved!.id);
    expect(await repository.findById(saved!.id)).toBeNull();
  });
});
