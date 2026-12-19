import { UserRole, UserStatus } from '@prisma/client';
import { UserEntity } from '../entities/user.entity';
import { UserMapper } from './user.mapper';

describe('UserMapper', () => {
  const baseEntity: UserEntity = {
    id: 1,
    username: 'danago_user',
    fullName: 'Nguyen Van A',
    email: 'a@example.com',
    supabaseId: null,
    hasPassword: true,
    passwordHash: 'secret-hash-should-not-leak',
    avatarUrl: null,
    bio: null,
    role: UserRole.USER,
    status: UserStatus.ACTIVE,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    phoneNumber: null,
  } as any;

  it('map đúng trường và không lộ passwordHash', () => {
    const dto = UserMapper.toResponseDto(baseEntity);
    expect(dto).toEqual({
      id: 1,
      username: 'danago_user',
      fullName: 'Nguyen Van A',
      email: 'a@example.com',
      avatarUrl: null,
      authProvider: 'password',
      hasPassword: true,
      bio: null,
      role: UserRole.USER,
      status: UserStatus.ACTIVE,
      createdAt: '2026-01-01T00:00:00.000Z',
      phoneNumber: null,
      followersCount: 0,
      followingCount: 0,
    });
    expect((dto as any).passwordHash).toBeUndefined();
  });

  it('nhận diện authProvider là google khi có supabaseId và giữ followers/following', () => {
    const dto = UserMapper.toResponseDto({
      ...baseEntity,
      supabaseId: '11111111-1111-1111-1111-111111111111',
      followersCount: 10,
      followingCount: 5,
    });
    expect(dto.authProvider).toBe('google');
    expect(dto.followersCount).toBe(10);
    expect(dto.followingCount).toBe(5);
  });
});
