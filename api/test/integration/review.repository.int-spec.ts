import { ContentStatus } from '@prisma/client';
import { PrismaService } from '../../src/shared/database/prisma.service';
import { ReviewRepository } from '../../src/modules/community/repositories/review.repository';
import { createDestination, createReview, createUser } from '../utils/factories';
import { resetDb } from '../utils/prisma-test.helper';

describe('ReviewRepository (integration)', () => {
  let prisma: PrismaService;
  let repository: ReviewRepository;

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    repository = new ReviewRepository(prisma);
  });

  beforeEach(async () => {
    await resetDb(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('findByDestinationId chỉ trả về review APPROVED của đúng destination và include user + images', async () => {
    const user1 = await createUser(prisma);
    const user2 = await createUser(prisma);
    const dest1 = await createDestination(prisma);
    const dest2 = await createDestination(prisma);

    await createReview(prisma, user1.id, dest1.id, { status: ContentStatus.APPROVED, comment: 'Ok' });
    await createReview(prisma, user2.id, dest1.id, { status: ContentStatus.PENDING, comment: 'Hidden' });
    await createReview(prisma, user1.id, dest2.id, { status: ContentStatus.APPROVED, comment: 'Other dest' });

    const reviews = (await repository.findByDestinationId(dest1.id)) as any[];

    expect(reviews).toHaveLength(1);
    expect(reviews[0].comment).toBe('Ok');
    expect(reviews[0].user?.fullName).toBe(user1.fullName);
    expect(Array.isArray(reviews[0].images)).toBe(true);
  });
});
