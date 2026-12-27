import { ContentStatus, UserRole } from '@prisma/client';
import { PrismaService } from '../../src/shared/database/prisma.service';
import { DiningRepository } from '../../src/modules/dining/repositories/dining.repository';
import { createUser } from '../utils/factories';
import { resetDb } from '../utils/prisma-test.helper';

describe('DiningRepository (integration)', () => {
  let prisma: PrismaService;
  let repository: DiningRepository;

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    repository = new DiningRepository(prisma);
  });

  beforeEach(async () => {
    await resetDb(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  const createDining = (name: string, createdBy: number) =>
    prisma.dining.create({
      data: {
        name,
        type: 'quan_an',
        address: 'Đà Nẵng',
        district: 'Hải Châu',
        latitude: 16.06,
        longitude: 108.22,
        status: ContentStatus.APPROVED,
        createdBy,
      },
    });

  it('findAll proposalsOnly chỉ lấy quán do người dùng thường đề xuất', async () => {
    const admin = await createUser(prisma, { role: UserRole.ADMIN });
    const user = await createUser(prisma);
    await createDining('Quán admin tạo', admin.id);
    await createDining('Quán người dùng đề xuất', user.id);

    const all = await repository.findAll({ status: 'APPROVED' });
    expect(all).toHaveLength(2);

    const proposals = await repository.findAll({
      status: 'APPROVED',
      proposalsOnly: true,
    });
    expect(proposals.map((d) => d.name)).toEqual(['Quán người dùng đề xuất']);
  });
});
