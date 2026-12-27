import { BadRequestException, ForbiddenException, Inject, Injectable, forwardRef } from '@nestjs/common';
import { NotificationType } from '@prisma/client';
import { ChangePasswordDto } from '../dto/change-password.dto';
import { DestinationService } from '../../destination/services/destination.service';
import { NotificationService } from '../../notification/services/notification.service';
import { SupabaseStorageService } from '../../../shared/storage/supabase-storage.service';
import * as bcrypt from 'bcrypt';
import { UserRepository } from '../repositories/user.repository';
import { UserMapper } from '../mappers/user.mapper';
import { UserResponseDto } from '../dto/user-response.dto';
import { CreateUserDto } from '../dto/create-user.dto';
import { UpdateUserRoleDto, UpdateUserStatusDto } from '../dto/update-user.dto';
import { UserNotFoundException } from '../exceptions/user-not-found.exception';
import { UserAlreadyExistsException } from '../exceptions/user-already-exists.exception';
import { UpdateProfileDto } from '../dto/update-profile.dto';
import { PasswordResetService } from './password-reset.service';

@Injectable()
export class UserService {
  async updateAvatar(userId: number, file: Express.Multer.File) {
    const user = await this.userRepository.findById(userId);
    if (!user) throw new UserNotFoundException(userId);
    if (user.status !== 'ACTIVE') throw new ForbiddenException('Tài khoản chưa hoạt động hoặc đã bị khóa.');
    if (!file || !file.buffer?.length || file.size > 5 * 1024 * 1024) throw new BadRequestException('Vui lòng chọn ảnh tối đa 5MB.');
    const buffer = file.buffer;
    const valid = (file.mimetype === 'image/jpeg' && buffer.subarray(0, 3).equals(Buffer.from([255, 216, 255])))
      || (file.mimetype === 'image/png' && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
      || (file.mimetype === 'image/webp' && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP');
    if (!valid) throw new BadRequestException('Nội dung ảnh không hợp lệ. Vui lòng chọn ảnh JPG, PNG hoặc WebP.');
    const bucket = 'avater_image';
    const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[file.mimetype];
    const avatarUrl = await this.storageService.uploadFile({ ...file, originalname: `avatar.${extension}` }, bucket, String(userId));
    try {
      const updated = await this.userRepository.update(userId, { avatarUrl });
      return UserMapper.toResponseDto(updated);
    } catch (error) {
      await this.storageService.deleteFileByUrl(avatarUrl, bucket);
      throw error;
    }
  }

  async changePassword(userId: number, dto: ChangePasswordDto, passwordResetRequired = false) {
    const user = await this.userRepository.findById(userId);
    if (!user) throw new UserNotFoundException(userId);
    if (user.status !== 'ACTIVE') throw new ForbiddenException('Tài khoản chưa hoạt động hoặc đã bị khóa.');
    if (dto.newPassword !== dto.confirmPassword) throw new BadRequestException('Xác nhận mật khẩu mới không khớp.');
    if (Buffer.byteLength(dto.newPassword, 'utf8') > 72) throw new BadRequestException('Mật khẩu mới vượt quá giới hạn 72 byte.');

    if (!user.hasPassword) {
      const hash = await bcrypt.hash(dto.newPassword, 10);
      const created = await this.userRepository.setInitialPassword(userId, hash);
      if (!created) throw new BadRequestException('Không thể thiết lập mật khẩu. Vui lòng thử lại.');
      return { message: 'Thiết lập mật khẩu thành công. Bạn có thể đăng nhập bằng email và mật khẩu.' };
    }

    if (passwordResetRequired) {
      if (!this.passwordResetService.hasAuthenticatedReset(userId)) {
        throw new BadRequestException('Phiên đặt lại mật khẩu không còn hợp lệ. Vui lòng yêu cầu mật khẩu tạm thời mới.');
      }
      if (await this.passwordResetService.matchesAuthenticatedPassword(userId, dto.newPassword)
        || await bcrypt.compare(dto.newPassword, user.passwordHash)) {
        throw new BadRequestException('Mật khẩu mới phải khác mật khẩu hiện tại và mật khẩu tạm thời.');
      }
      const hash = await bcrypt.hash(dto.newPassword, 10);
      const updated = await this.userRepository.changePassword(userId, user.passwordHash, hash);
      if (!updated) throw new BadRequestException('Mật khẩu đã thay đổi. Vui lòng đăng nhập lại.');
      this.passwordResetService.clearReset(userId);
      return { message: 'Đổi mật khẩu thành công.' };
    }

    if (!dto.currentPassword) throw new BadRequestException('Vui lòng nhập mật khẩu hiện tại.');
    if (!(await bcrypt.compare(dto.currentPassword, user.passwordHash))) throw new BadRequestException('Mật khẩu hiện tại không đúng.');
    if (await bcrypt.compare(dto.newPassword, user.passwordHash)) throw new BadRequestException('Mật khẩu mới phải khác mật khẩu hiện tại.');
    const hash = await bcrypt.hash(dto.newPassword, 10);
    const updated = await this.userRepository.changePassword(userId, user.passwordHash, hash);
    if (!updated) throw new BadRequestException('Mật khẩu đã thay đổi. Vui lòng kiểm tra lại mật khẩu hiện tại.');
    return { message: 'Đổi mật khẩu thành công.' };
  }

  async getPreferences(userId: number) {
    this.validatePreferenceUser(userId);
    const preferences = await this.userRepository.getPreferences(userId);
    return { categoryIds: preferences.map((item) => item.categoryId) };
  }

  async updatePreferences(userId: number, categoryIds: number[]) {
    this.validatePreferenceUser(userId);
    const categories = await this.destinationService.findCategoriesByIds(categoryIds);
    if (categories.length !== categoryIds.length) throw new BadRequestException('Danh mục sở thích không hợp lệ.');
    return this.userRepository.savePreferences(userId, categoryIds);
  }

  async getPreferenceCategoryIds(userId: number): Promise<number[]> {
    const preferences = await this.userRepository.getPreferences(userId);
    return preferences.map((item) => item.categoryId);
  }

  findActiveUserIds(): Promise<number[]> {
    return this.userRepository.findActiveUserIds();
  }

  findFirstUserId(): Promise<number | null> {
    return this.userRepository.findFirstUserId();
  }

  findDisplayName(id: number): Promise<string | null> {
    return this.userRepository.findDisplayName(id);
  }

  findTravelProfile(userId: number) {
    return this.userRepository.findTravelProfile(userId);
  }

  async userExists(id: number): Promise<boolean> {
    const user = await this.userRepository.findById(id);
    return Boolean(user);
  }

  private validatePreferenceUser(userId: number) {
    if (!Number.isSafeInteger(userId) || userId <= 0) throw new BadRequestException('Người dùng không hợp lệ.');
  }
  constructor(
    private readonly userRepository: UserRepository,
    private readonly storageService: SupabaseStorageService,
    private readonly passwordResetService: PasswordResetService,
    private readonly notificationService: NotificationService,
    @Inject(forwardRef(() => DestinationService))
    private readonly destinationService: DestinationService,
  ) { }

  async getUserProfile(id: number): Promise<UserResponseDto> {
    const user = await this.userRepository.findById(id);
    if (!user) {
      throw new UserNotFoundException(id);
    }
    return UserMapper.toResponseDto(user);
  }

  async listUsers(): Promise<UserResponseDto[]> {
    const users = await this.userRepository.findAll();
    return users.map((u) => UserMapper.toResponseDto(u));
  }

  async createUser(dto: CreateUserDto): Promise<UserResponseDto> {
    const email = dto.email.trim().toLowerCase();
    const username = dto.username.trim();
    if (await this.userRepository.findByEmail(email)) {
      throw new UserAlreadyExistsException('Email', email);
    }
    if (await this.userRepository.findByUsername(username)) {
      throw new UserAlreadyExistsException('Tên đăng nhập', username);
    }

    const created = await this.userRepository.create({
      username,
      fullName: dto.fullName.trim(),
      email,
      passwordHash: await bcrypt.hash(dto.password, 10),
      hasPassword: true,
      role: dto.role,
      status: 'ACTIVE',
    });
    return UserMapper.toResponseDto(created);
  }
  async updateProfile(
    userId: number,
    dto: UpdateProfileDto,
  ): Promise<UserResponseDto> {
    await this.getUserProfile(userId);

    if (dto.categoryIds !== undefined) {
      const categories = await this.destinationService.findCategoriesByIds(dto.categoryIds);
      if (categories.length !== dto.categoryIds.length) throw new BadRequestException('Danh mục sở thích không hợp lệ.');
    }
    const user = await this.userRepository.updateProfile(userId, {
      fullName: dto.fullName,
      phoneNumber: dto.phoneNumber || null,
      bio: dto.bio || null,
    }, dto.categoryIds);

    return UserMapper.toResponseDto(user);
  }

  updateStatus(id: number, dto: UpdateUserStatusDto, currentUserId: number): Promise<UserResponseDto> {
    return this.updateOther(id, { status: dto.status }, currentUserId);
  }

  updateRole(id: number, dto: UpdateUserRoleDto, currentUserId: number): Promise<UserResponseDto> {
    return this.updateOther(id, { role: dto.role }, currentUserId);
  }

  // Admin không được tự khóa / tự hạ quyền để tránh mất quyền quản trị
  private async updateOther(id: number, data: UpdateUserStatusDto | UpdateUserRoleDto, currentUserId: number) {
    if (id === currentUserId) {
      throw new BadRequestException('Không thể tự khóa hoặc tự đổi vai trò của chính mình.');
    }
    await this.getUserProfile(id);
    return UserMapper.toResponseDto(await this.userRepository.update(id, data));
  }

  async toggleFollow(followerId: number, followingId: number) {
    const target = await this.userRepository.findById(followingId);
    if (!target) throw new UserNotFoundException(followingId);
    const result = await this.userRepository.toggleFollow(followerId, followingId);
    if (result.isFollowing && followerId !== followingId) {
      const followerName = (await this.userRepository.findDisplayName(followerId)) || 'Một người dùng';
      await this.notificationService.createNotification({
        userId: followingId,
        type: NotificationType.COMMUNITY,
        title: 'Người theo dõi mới',
        content: `${followerName} đã bắt đầu theo dõi bạn.`,
        referenceType: 'USER',
        referenceId: followerId,
      });
    }
    return result;
  }

  async getFollowStats(targetUserId: number, currentUserId?: number) {
    return this.userRepository.getFollowStats(targetUserId, currentUserId);
  }

  async searchUsers(query: string, currentUserId?: number) {
    return this.userRepository.searchActiveUsers(query, currentUserId);
  }

  async getSuggestedUsers(currentUserId: number, limit = 5) {
    return this.userRepository.findSuggestedUsers(currentUserId, limit);
  }

  async getFollowList(
    targetUserId: number,
    kind: 'followers' | 'following',
    currentUserId?: number,
  ) {
    return this.userRepository.getFollowList(targetUserId, kind, currentUserId);
  }
}
