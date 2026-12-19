import { UserRole, UserStatus } from '@prisma/client';
import { PrismaService } from '../../src/shared/database/prisma.service';
import { UserRepository } from '../../src/modules/identity/repositories/user.repository';
import { createCategory, createUser } from '../utils/factories';
import { resetDb } from '../utils/prisma-test.helper';

describe('UserRepository (integration)', () => {
  let prisma: PrismaService;
  let repository: UserRepository;

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    repository = new UserRepository(prisma);
  });

  beforeEach(async () => {
    await resetDb(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('findByEmailOrUsername tìm đúng theo email hoặc username và tạo user unique', async () => {
    const user = await createUser(prisma, {
      username: 'danago_tester',
      email: 'tester@danago.vn',
      role: UserRole.USER,
    });

    expect((await repository.findByEmailOrUsername('tester@danago.vn'))?.id).toBe(user.id);
    expect((await repository.findByEmailOrUsername('danago_tester'))?.id).toBe(user.id);
    expect(await repository.findByEmailOrUsername('missing')).toBeNull();
  });

  it('savePreferences và getPreferences lưu và trả về đúng categoryIds', async () => {
    const user = await createUser(prisma);
    const c1 = await createCategory(prisma, { name: 'Biển' });
    const c2 = await createCategory(prisma, { name: 'Ẩm thực' });

    await repository.savePreferences(user.id, [c1.id, c2.id]);
    const prefs = await repository.getPreferences(user.id);
    expect(prefs.map((p) => p.categoryId).sort()).toEqual([c1.id, c2.id].sort());
  });

  it('toggleFollow cập nhật trạng thái follow và thống kê', async () => {
    const u1 = await createUser(prisma);
    const u2 = await createUser(prisma);

    const first = await repository.toggleFollow(u1.id, u2.id);
    expect(first.isFollowing).toBe(true);

    const stats = await repository.getFollowStats(u2.id, u1.id);
    expect(stats.followersCount).toBe(1);
    expect(stats.isFollowing).toBe(true);

    const second = await repository.toggleFollow(u1.id, u2.id);
    expect(second.isFollowing).toBe(false);
  });

  it('changePassword chỉ đổi khi previousHash khớp', async () => {
    const user = await createUser(prisma, { passwordHash: 'old-hash' });
    expect(await repository.changePassword(user.id, 'wrong-hash', 'new-hash')).toBe(false);
    expect(await repository.changePassword(user.id, 'old-hash', 'new-hash')).toBe(true);

    const updated = await repository.update(user.id, { status: UserStatus.LOCKED });
    expect(updated.status).toBe(UserStatus.LOCKED);
  });
});
