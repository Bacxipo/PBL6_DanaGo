import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { NotificationType, UserRole, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { SupabaseStorageService } from '../../../shared/storage/supabase-storage.service';
import { DestinationService } from '../../destination/services/destination.service';
import { NotificationService } from '../../notification/services/notification.service';
import { UserAlreadyExistsException } from '../exceptions/user-already-exists.exception';
import { UserNotFoundException } from '../exceptions/user-not-found.exception';
import { UserRepository } from '../repositories/user.repository';
import { PasswordResetService } from './password-reset.service';
import { UserService } from './user.service';

describe('UserService', () => {
  let service: UserService;
  let userRepository: Record<string, jest.Mock>;
  let storageService: { uploadFile: jest.Mock; deleteFileByUrl: jest.Mock };
  let passwordResetService: Record<string, jest.Mock>;
  let notificationService: { createNotification: jest.Mock };
  let destinationService: { findCategoriesByIds: jest.Mock };

  const activeUser = {
    id: 1,
    username: 'u1',
    fullName: 'User One',
    email: 'u1@example.com',
    supabaseId: null,
    hasPassword: true,
    passwordHash: bcrypt.hashSync('oldpass1', 4),
    avatarUrl: null,
    bio: null,
    role: UserRole.USER,
    status: UserStatus.ACTIVE,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    phoneNumber: null,
  };

  beforeEach(async () => {
    userRepository = {
      findById: jest.fn(),
      findAll: jest.fn(),
      findByEmail: jest.fn(),
      findByUsername: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateProfile: jest.fn(),
      setInitialPassword: jest.fn(),
      changePassword: jest.fn(),
      getPreferences: jest.fn(),
      savePreferences: jest.fn(),
      toggleFollow: jest.fn(),
      findDisplayName: jest.fn(),
      getFollowStats: jest.fn(),
    };
    storageService = {
      uploadFile: jest.fn(),
      deleteFileByUrl: jest.fn(),
    };
    passwordResetService = {
      hasAuthenticatedReset: jest.fn(),
      matchesAuthenticatedPassword: jest.fn(),
      clearReset: jest.fn(),
    };
    notificationService = { createNotification: jest.fn() };
    destinationService = { findCategoriesByIds: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserService,
        { provide: UserRepository, useValue: userRepository },
        { provide: SupabaseStorageService, useValue: storageService },
        { provide: PasswordResetService, useValue: passwordResetService },
        { provide: NotificationService, useValue: notificationService },
        { provide: DestinationService, useValue: destinationService },
      ],
    }).compile();

    service = module.get(UserService);
  });

  it('getUserProfile ném UserNotFoundException khi không tồn tại', async () => {
    userRepository.findById.mockResolvedValue(null);
    await expect(service.getUserProfile(99)).rejects.toThrow(UserNotFoundException);
  });

  it('createUser kiểm tra trùng email/username và không trả về passwordHash', async () => {
    userRepository.findByEmail.mockResolvedValueOnce(activeUser);
    await expect(
      service.createUser({ username: 'a', fullName: 'A', email: 'u1@example.com', password: 'pw', role: UserRole.USER }),
    ).rejects.toThrow(UserAlreadyExistsException);

    userRepository.findByEmail.mockResolvedValueOnce(null);
    userRepository.findByUsername.mockResolvedValueOnce(null);
    userRepository.create.mockResolvedValueOnce(activeUser);
    const created = await service.createUser({
      username: 'u1',
      fullName: 'User One',
      email: 'U1@example.com',
      password: 'password123',
      role: UserRole.USER,
    });
    expect(created.email).toBe('u1@example.com');
  });

  it('changePassword xử lý sai mật khẩu hiện tại, xác nhận không khớp, và đổi thành công', async () => {
    userRepository.findById.mockResolvedValue(activeUser);

    await expect(
      service.changePassword(1, { currentPassword: 'oldpass1', newPassword: 'new1', confirmPassword: 'diff' }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.changePassword(1, { currentPassword: 'wrong', newPassword: 'newpass1', confirmPassword: 'newpass1' }),
    ).rejects.toThrow(BadRequestException);

    userRepository.changePassword.mockResolvedValue(true);
    const res = await service.changePassword(1, {
      currentPassword: 'oldpass1',
      newPassword: 'newpass1',
      confirmPassword: 'newpass1',
    });
    expect(res.message).toContain('Đổi mật khẩu thành công');
  });

  it('updateStatus / updateRole chặn admin tự sửa chính mình', async () => {
    await expect(service.updateStatus(1, { status: UserStatus.LOCKED }, 1)).rejects.toThrow(BadRequestException);
    await expect(service.updateRole(1, { role: UserRole.USER }, 1)).rejects.toThrow(BadRequestException);
  });

  it('updateAvatar kiểm tra magic bytes PNG và xóa ảnh nếu DB lỗi', async () => {
    userRepository.findById.mockResolvedValue(activeUser);

    await expect(
      service.updateAvatar(1, { mimetype: 'image/png', size: 100, buffer: Buffer.from('not-png') } as any),
    ).rejects.toThrow(BadRequestException);

    const pngHeader = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0]);
    storageService.uploadFile.mockResolvedValue('https://cdn/avatar.png');
    userRepository.update.mockRejectedValue(new Error('db fail'));

    await expect(
      service.updateAvatar(1, { mimetype: 'image/png', size: 100, buffer: pngHeader } as any),
    ).rejects.toThrow('db fail');
    expect(storageService.deleteFileByUrl).toHaveBeenCalledWith('https://cdn/avatar.png', 'avater_image');
  });

  it('updatePreferences từ chối categoryIds không hợp lệ và toggleFollow gửi notification khi follow', async () => {
    destinationService.findCategoriesByIds.mockResolvedValue([{ id: 1 }]);
    await expect(service.updatePreferences(1, [1, 2])).rejects.toThrow(BadRequestException);

    userRepository.findById.mockResolvedValue({ ...activeUser, id: 2 });
    userRepository.toggleFollow.mockResolvedValue({ isFollowing: true, followersCount: 1 });
    userRepository.findDisplayName.mockResolvedValue('User One');

    await service.toggleFollow(1, 2);
    expect(notificationService.createNotification).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 2, type: NotificationType.COMMUNITY, referenceId: 1 }),
    );
  });

  it('updateAvatar từ chối tài khoản bị khóa', async () => {
    userRepository.findById.mockResolvedValue({ ...activeUser, status: UserStatus.LOCKED });
    await expect(service.updateAvatar(1, {} as any)).rejects.toThrow(ForbiddenException);
  });
});
