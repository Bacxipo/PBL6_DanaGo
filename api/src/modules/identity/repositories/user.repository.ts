import { ConflictException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/database/prisma.service';
import { UserRole, UserStatus } from '@prisma/client';
import { UserEntity } from '../entities/user.entity';

@Injectable()
export class UserRepository {
  async linkSupabaseIdentity(id: number, supabaseId: string, passwordHash: string): Promise<UserEntity> {
    try {
      const updated = await this.prisma.user.updateMany({
        where: { id, passwordHash, status: 'ACTIVE', OR: [{ supabaseId: null }, { supabaseId }] },
        data: { supabaseId },
      });
      if (updated.count !== 1) throw new ConflictException('Tài khoản đã thay đổi hoặc đã liên kết Google khác.');
    } catch (error) {
      if (error?.code === 'P2002') throw new ConflictException('Google này đã liên kết với tài khoản khác.');
      throw error;
    }
    return (await this.findById(id))!;
  }

  async changePassword(id: number, previousHash: string, passwordHash: string): Promise<boolean> {
    const result = await this.prisma.user.updateMany({
      where: { id, passwordHash: previousHash, hasPassword: true, status: 'ACTIVE' },
      data: { passwordHash },
    });
    return result.count === 1;
  }

  async setInitialPassword(id: number, passwordHash: string): Promise<boolean> {
    const result = await this.prisma.user.updateMany({
      where: { id, hasPassword: false, status: 'ACTIVE' },
      data: { passwordHash, hasPassword: true },
    });
    return result.count === 1;
  }

  async getPreferences(userId: number) {
    return this.prisma.userPreference.findMany({ where: { userId }, select: { categoryId: true } });
  }

  async findActiveUserIds(): Promise<number[]> {
    const users = await this.prisma.user.findMany({
      where: { status: UserStatus.ACTIVE },
      select: { id: true },
    });
    return users.map((u) => u.id);
  }

  async findFirstUserId(): Promise<number | null> {
    const user = await this.prisma.user.findFirst({ select: { id: true } });
    return user ? user.id : null;
  }

  async findDisplayName(id: number): Promise<string | null> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { fullName: true, username: true },
    });
    return user ? (user.fullName || user.username || null) : null;
  }

  async findTravelProfile(userId: number) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        preferences: {
          include: {
            category: true,
          },
        },
      },
    });
  }

  async savePreferences(userId: number, categoryIds: number[]) {
    await this.prisma.$transaction([
      this.prisma.userPreference.deleteMany({ where: { userId } }),
      this.prisma.userPreference.createMany({ data: categoryIds.map((categoryId) => ({ userId, categoryId })) }),
    ]);
    return { categoryIds };
  }
  constructor(private readonly prisma: PrismaService) { }

  async findBySupabaseId(supabaseId: string): Promise<UserEntity | null> {
    const user = await this.prisma.user.findUnique({ where: { supabaseId } });
    return user ? this.mapToEntity(user) : null;
  }

  async findById(id: number): Promise<UserEntity | null> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        _count: { select: { followers: true, following: true } },
      },
    });
    if (!user) return null;
    return this.mapToEntity(user);
  }

  async findByEmail(email: string): Promise<UserEntity | null> {
    const user = await this.prisma.user.findFirst({
      where: { email: { equals: email.trim(), mode: 'insensitive' } },
    });
    if (!user) return null;
    return this.mapToEntity(user);
  }

  async findByUsername(username: string): Promise<UserEntity | null> {
    const user = await this.prisma.user.findUnique({ where: { username } });
    if (!user) return null;
    return this.mapToEntity(user);
  }

  async findByEmailOrUsername(emailOrUsername: string): Promise<UserEntity | null> {
    const trimmed = emailOrUsername.trim();
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email: { equals: trimmed, mode: 'insensitive' } },
          { username: trimmed },
        ],
      },
    });
    if (!user) return null;
    return this.mapToEntity(user);
  }

  async create(data: Partial<UserEntity>): Promise<UserEntity> {
    const created = await this.prisma.user.create({
      data: {
        supabaseId: data.supabaseId,
        hasPassword: data.hasPassword ?? true,
        username: data.username!,
        fullName: data.fullName!,
        email: data.email!,
        passwordHash: data.passwordHash!,
        avatarUrl: data.avatarUrl,
        bio: data.bio,
        role: (data.role as any) || 'USER',
        status: (data.status as any) || 'ACTIVE',
      },
    });
    return this.mapToEntity(created);
  }

  async findAll(): Promise<UserEntity[]> {
    const users = await this.prisma.user.findMany({ orderBy: { createdAt: 'desc' } });
    return users.map((u) => this.mapToEntity(u));
  }

  async update(id: number, data: { status?: UserStatus; role?: UserRole; avatarUrl?: string | null }): Promise<UserEntity> {
    const updated = await this.prisma.user.update({ where: { id }, data });
    return this.mapToEntity(updated);
  }
  async updateProfile(
    id: number,
    data: {
      fullName: string;
      phoneNumber: string | null;
      bio: string | null;
    },
    categoryIds?: number[],
  ): Promise<UserEntity> {
    const updated = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({ where: { id }, data });
      if (categoryIds !== undefined) {
        await tx.userPreference.deleteMany({ where: { userId: id } });
        if (categoryIds.length) await tx.userPreference.createMany({ data: categoryIds.map((categoryId) => ({ userId: id, categoryId })) });
      }
      return user;
    });

    return this.mapToEntity(updated);
  }
  private mapToEntity(row: any): UserEntity {
    return {
      id: row.id,
      supabaseId: row.supabaseId,
      hasPassword: row.hasPassword,
      username: row.username,
      fullName: row.fullName,
      email: row.email,
      passwordHash: row.passwordHash,
      avatarUrl: row.avatarUrl,
      bio: row.bio,
      role: row.role,
      status: row.status,
      createdAt: new Date(row.createdAt),
      phoneNumber: row.phoneNumber,
      followersCount: row._count?.followers ?? 0,
      followingCount: row._count?.following ?? 0,
    };
  }

  async toggleFollow(followerId: number, followingId: number) {
    const existing = await this.prisma.userFollow.findUnique({
      where: { followerId_followingId: { followerId, followingId } },
    });
    let isFollowing = false;
    if (existing) {
      await this.prisma.userFollow.delete({
        where: { followerId_followingId: { followerId, followingId } },
      });
      isFollowing = false;
    } else {
      await this.prisma.userFollow.create({
        data: { followerId, followingId },
      });
      isFollowing = true;
    }
    const followersCount = await this.prisma.userFollow.count({
      where: { followingId },
    });
    return { isFollowing, followersCount };
  }

  async getFollowStats(targetUserId: number, currentUserId?: number) {
    const [followersCount, followingCount, isFollowing] = await Promise.all([
      this.prisma.userFollow.count({ where: { followingId: targetUserId } }),
      this.prisma.userFollow.count({ where: { followerId: targetUserId } }),
      currentUserId
        ? this.prisma.userFollow.findUnique({
            where: {
              followerId_followingId: { followerId: currentUserId, followingId: targetUserId },
            },
          }).then((res) => !!res)
        : false,
    ]);
    return { followersCount, followingCount, isFollowing };
  }

  async searchActiveUsers(query: string, currentUserId?: number, limit = 10) {
    const q = query.trim();
    if (!q) return [];
    const users = await this.prisma.user.findMany({
      where: {
        status: 'ACTIVE',
        role: 'USER',
        ...(currentUserId ? { id: { not: currentUserId } } : {}),
        OR: [
          { fullName: { contains: q, mode: 'insensitive' } },
          { username: { contains: q, mode: 'insensitive' } },
        ],
      },
      take: limit,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        username: true,
        fullName: true,
        avatarUrl: true,
        ...(currentUserId
          ? {
              followers: {
                where: { followerId: currentUserId },
                select: { followerId: true },
              },
            }
          : {}),
      },
    });
    return users.map((u: any) => ({
      id: u.id,
      username: u.username,
      fullName: u.fullName,
      avatarUrl: u.avatarUrl,
      isFollowing: Array.isArray(u.followers) && u.followers.length > 0,
    }));
  }

  async findSuggestedUsers(currentUserId: number, limit = 5) {
    const [myPrefs, myFollows] = await Promise.all([
      this.prisma.userPreference.findMany({
        where: { userId: currentUserId },
        select: { categoryId: true },
      }),
      this.prisma.userFollow.findMany({
        where: { followerId: currentUserId },
        select: { followingId: true },
      }),
    ]);

    const myCategoryIds = myPrefs.map((p) => p.categoryId);
    const followingIds = myFollows.map((f) => f.followingId);
    const excludeIds = [currentUserId, ...followingIds];

    const candidates = await this.prisma.user.findMany({
      where: {
        id: { notIn: excludeIds },
        status: 'ACTIVE',
        role: 'USER',
      },
      take: 30,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        username: true,
        fullName: true,
        avatarUrl: true,
        preferences: myCategoryIds.length
          ? { where: { categoryId: { in: myCategoryIds } }, select: { categoryId: true } }
          : false,
        followers: followingIds.length
          ? {
              where: { followerId: { in: followingIds } },
              select: { follower: { select: { username: true, fullName: true } } },
            }
          : false,
      },
    });

    return candidates
      .map((u: any) => {
        const sharedCount = Array.isArray(u.preferences) ? u.preferences.length : 0;
        const mutuals: string[] = Array.isArray(u.followers)
          ? u.followers.map((f: any) => f.follower?.fullName || f.follower?.username).filter(Boolean)
          : [];
        const reason =
          mutuals.length > 0
            ? mutuals.length === 1
              ? `Người theo dõi: ${mutuals[0]}`
              : `Người theo dõi: ${mutuals[0]} và ${mutuals.length - 1} người khác`
            : sharedCount > 0
              ? `Chung ${sharedCount} sở thích du lịch`
              : 'Gợi ý cho bạn';
        return {
          id: u.id,
          username: u.username,
          fullName: u.fullName,
          avatarUrl: u.avatarUrl,
          isFollowing: false,
          reason,
          score: mutuals.length * 3 + sharedCount * 2,
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(({ score: _score, ...rest }) => rest);
  }

  async getFollowList(
    targetUserId: number,
    kind: 'followers' | 'following',
    currentUserId?: number,
  ) {
    const userSelect = {
      id: true,
      username: true,
      fullName: true,
      avatarUrl: true,
      ...(currentUserId
        ? {
            followers: {
              where: { followerId: currentUserId },
              select: { followerId: true },
            },
          }
        : {}),
    };

    const rows =
      kind === 'followers'
        ? await this.prisma.userFollow.findMany({
            where: { followingId: targetUserId },
            orderBy: { createdAt: 'desc' },
            select: { follower: { select: userSelect } },
          })
        : await this.prisma.userFollow.findMany({
            where: { followerId: targetUserId },
            orderBy: { createdAt: 'desc' },
            select: { following: { select: userSelect } },
          });

    return rows.map((row: any) => {
      const u = kind === 'followers' ? row.follower : row.following;
      return {
        id: u.id,
        username: u.username,
        fullName: u.fullName,
        avatarUrl: u.avatarUrl,
        isFollowing: Array.isArray(u.followers) && u.followers.length > 0,
      };
    });
  }
}
