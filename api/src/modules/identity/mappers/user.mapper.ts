import { UserEntity } from '../entities/user.entity';
import { UserResponseDto } from '../dto/user-response.dto';

export class UserMapper {
  static toResponseDto(entity: UserEntity): UserResponseDto {
    return {
      id: entity.id,
      username: entity.username,
      fullName: entity.fullName,
      email: entity.email,
      avatarUrl: entity.avatarUrl,
      authProvider: entity.supabaseId ? 'google' : 'password',
      hasPassword: entity.hasPassword,
      bio: entity.bio,
      role: entity.role,
      status: entity.status,
      createdAt: entity.createdAt.toISOString(),
      phoneNumber: entity.phoneNumber,
      followersCount: entity.followersCount ?? 0,
      followingCount: entity.followingCount ?? 0,
    };
  }
}
