import { ContentStatus, PrismaClient, UserRole } from '@prisma/client';

let seq = 0;
const nextSeq = () => ++seq;

export async function createUser(
  prisma: any,
  overrides: Partial<{
    username: string;
    fullName: string;
    email: string;
    passwordHash: string;
    hasPassword: boolean;
    role: UserRole;
  }> = {},
) {
  const n = nextSeq();
  return prisma.user.create({
    data: {
      username: overrides.username ?? `user_${n}`,
      fullName: overrides.fullName ?? `Test User ${n}`,
      email: overrides.email ?? `user_${n}@test.local`,
      passwordHash: overrides.passwordHash ?? '$2b$10$testplaceholderhash',
      hasPassword: overrides.hasPassword ?? true,
      role: overrides.role ?? UserRole.USER,
    } as any,
  });
}

export async function createCategory(
  prisma: any,
  overrides: Partial<{ name: string; iconUrl: string | null }> = {},
) {
  const n = nextSeq();
  return prisma.category.create({
    data: {
      name: overrides.name ?? `Category ${n}`,
      iconUrl: overrides.iconUrl ?? null,
    },
  });
}

export async function createDestination(
  prisma: any,
  overrides: Partial<{
    name: string;
    district: string;
    categoryId: number;
    status: ContentStatus;
    isFeatured: boolean;
    createdBy: number;
  }> = {},
) {
  const n = nextSeq();
  return prisma.destination.create({
    data: {
      name: overrides.name ?? `Destination ${n}`,
      district: overrides.district ?? 'Hai Chau',
      categoryId: overrides.categoryId,
      status: overrides.status ?? ContentStatus.APPROVED,
      isFeatured: overrides.isFeatured ?? false,
      createdBy: overrides.createdBy,
    },
  });
}

export async function createReview(
  prisma: any,
  userId: number,
  destinationId: number,
  overrides: Partial<{
    rating: number;
    comment: string;
    status: ContentStatus;
  }> = {},
) {
  return prisma.review.create({
    data: {
      userId,
      destinationId,
      rating: overrides.rating ?? 5,
      comment: overrides.comment ?? 'Great place!',
      status: overrides.status ?? ContentStatus.APPROVED,
    },
  });
}
