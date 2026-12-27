import { apiRequest } from './api-client';

export interface AuthResponse {
  accessToken: string;
  passwordResetRequired?: boolean;
}

export interface UserProfile {
  id: number;
  username: string;
  fullName: string | null;
  email: string;
  phoneNumber?: string | null;
  bio?: string | null;
  avatarUrl?: string | null;
  authProvider: 'google' | 'password';
  hasPassword?: boolean;
  followersCount?: number;
  followingCount?: number;
}

export function login(body: { emailOrUsername: string; password: string }) {
  return apiRequest<AuthResponse>('/identity/auth/login', {
    method: 'POST',
    body,
  });
}

export function register(body: {
  username: string;
  fullName: string;
  email: string;
  password: string;
}) {
  return apiRequest<AuthResponse>('/identity/auth/register', {
    method: 'POST',
    body,
  });
}

export function requestPasswordReset(email: string) {
  return apiRequest<{ message: string }>('/identity/auth/forgot-password', {
    method: 'POST',
    body: { email },
  });
}

export function changeMyPassword(
  body: { currentPassword?: string; newPassword: string; confirmPassword: string },
  token: string,
) {
  return apiRequest<{ message: string }>('/identity/users/me/password', {
    method: 'PATCH',
    body,
    token,
  });
}

export interface SuggestedUser {
  id: number;
  username: string;
  fullName: string | null;
  avatarUrl?: string | null;
  isFollowing: boolean;
  reason?: string;
}

export function getSuggestedUsers(token: string, limit = 5) {
  return apiRequest<SuggestedUser[]>(`/identity/users/suggestions?limit=${limit}`, { token });
}

export function searchUsers(query: string, token?: string | null) {
  return apiRequest<SuggestedUser[]>(
    `/identity/users/search?q=${encodeURIComponent(query)}`,
    token ? { token } : undefined,
  );
}

export function getFollowers(userId: number, token?: string | null) {
  return apiRequest<SuggestedUser[]>(
    `/identity/users/${userId}/followers`,
    token ? { token } : undefined,
  );
}

export function getFollowing(userId: number, token?: string | null) {
  return apiRequest<SuggestedUser[]>(
    `/identity/users/${userId}/following`,
    token ? { token } : undefined,
  );
}

export function getPublicProfile(userId: number) {
  return apiRequest<{
    id: number;
    username: string;
    fullName: string | null;
    avatarUrl?: string | null;
    authProvider: 'google' | 'password';
    bio?: string | null;
    followersCount?: number;
    followingCount?: number;
  }>(`/identity/users/${userId}/public`);
}

export function getFollowStats(userId: number, token: string) {
  return apiRequest<{ followersCount: number; followingCount: number; isFollowing: boolean }>(
    `/identity/users/${userId}/follow-stats`,
    { token },
  );
}

export function toggleFollow(userId: number, token: string) {
  return apiRequest<{ isFollowing: boolean; followersCount: number }>(
    `/identity/users/${userId}/follow`,
    { method: 'POST', token },
  );
}

export function updateMyAvatar(file: File, token: string) {
  const body = new FormData();
  body.append('file', file);
  return apiRequest<UserProfile>('/identity/users/me/avatar', {
    method: 'PATCH',
    body,
    token,
  });
}

export function getMyProfile(token: string) {
  return apiRequest<UserProfile>('/identity/users/me', { token });
}

export function updateMyProfile(
  body: {
    fullName: string;
    phoneNumber: string;
    bio: string;
    categoryIds?: number[];
  },
  token: string,
) {
  return apiRequest<UserProfile>('/identity/users/me', {
    method: 'PATCH',
    body,
    token,
  });
}
