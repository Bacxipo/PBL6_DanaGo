export class UserResponseDto {
  authProvider: 'google' | 'password';
  hasPassword: boolean;
  id: number;
  username: string;
  fullName: string;
  email: string;
  avatarUrl?: string;
  bio?: string;
  role: string;
  status: string;
  createdAt: string;
  phoneNumber?: string | null;
  followersCount?: number;
  followingCount?: number;
}
