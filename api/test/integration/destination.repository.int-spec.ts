import { ContentStatus, FeedPostType } from '@prisma/client';
import { PrismaService } from '../../src/shared/database/prisma.service';
import { DestinationRepository } from '../../src/modules/destination/repositories/destination.repository';
import {
  createCategory,
  createDestination,
  createUser,
} from '../utils/factories';
import { resetDb } from '../utils/prisma-test.helper';

describe('DestinationRepository (integration)', () => {
  let prisma: PrismaService;
  let repository: DestinationRepository;

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    repository = new DestinationRepository(prisma);
  });

  beforeEach(async () => {
    await resetDb(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('findAll lọc theo status, keyword và categoryId', async () => {
    const cat = await createCategory(prisma, { name: 'Biển' });
    await createDestination(prisma, {
      name: 'Bãi biển Mỹ Khê',
      district: 'Sơn Trà',
      categoryId: cat.id,
      status: ContentStatus.APPROVED,
    });
    await createDestination(prisma, {
      name: 'Điểm chờ duyệt',
      district: 'Hải Châu',
      categoryId: cat.id,
      status: ContentStatus.PENDING,
    });

    const approved = await repository.findAll(ContentStatus.APPROVED, 'Mỹ Khê', cat.id);
    expect(approved).toHaveLength(1);
    expect(approved[0].name).toBe('Bãi biển Mỹ Khê');
  });

  it('findAll proposalsOnly chỉ lấy địa điểm đề xuất từ bài đăng', async () => {
    const user = await createUser(prisma);
    await createDestination(prisma, {
      name: 'Admin tạo',
      status: ContentStatus.APPROVED,
    });
    const proposed = await createDestination(prisma, {
      name: 'Người dùng đề xuất',
      status: ContentStatus.APPROVED,
    });
    await prisma.feedPost.create({
      data: {
        userId: user.id,
        content: 'Đề xuất địa điểm',
        postType: FeedPostType.NEW_DESTINATION,
        destinationId: proposed.id,
      },
    });

    const all = await repository.findAll(ContentStatus.APPROVED);
    expect(all).toHaveLength(2);
    const onlyProposals = await repository.findAll(
      ContentStatus.APPROVED,
      undefined,
      undefined,
      undefined,
      true,
    );
    expect(onlyProposals.map((d) => d.name)).toEqual(['Người dùng đề xuất']);
  });

  it('findFeatured chỉ trả về địa điểm APPROVED và isFeatured = true', async () => {
    await createDestination(prisma, { name: 'A', status: ContentStatus.APPROVED, isFeatured: true });
    await createDestination(prisma, { name: 'B', status: ContentStatus.PENDING, isFeatured: true });

    const featured = await repository.findFeatured(10);
    expect(featured.map((d) => d.name)).toEqual(['A']);
  });

  it('createCategory / updateCategory / addImage / deleteImage hoạt động đúng', async () => {
    const cat = await repository.createCategory({ name: 'Văn hóa' });
    const updatedCat = await repository.updateCategory(cat.id, { name: 'Văn hóa & Lịch sử' });
    expect(updatedCat.name).toBe('Văn hóa & Lịch sử');

    const dest = await createDestination(prisma, { categoryId: cat.id });
    const img = await repository.addImage(dest.id, 'https://cdn/test.jpg');
    expect(await repository.imageUrlExists('https://cdn/test.jpg')).toBe(true);

    await repository.deleteImage(img.id);
    expect(await repository.imageUrlExists('https://cdn/test.jpg')).toBe(false);
  });
});
