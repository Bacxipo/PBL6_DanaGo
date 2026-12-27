import { BadRequestException, Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { UserRole } from '@prisma/client';
import { UserService } from '../services/user.service';
import { UserResponseDto } from '../dto/user-response.dto';
import { CreateUserDto } from '../dto/create-user.dto';
import { UpdateUserRoleDto, UpdateUserStatusDto } from '../dto/update-user.dto';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../../../shared/guards/optional-jwt-auth.guard';
import { RolesGuard } from '../../../shared/guards/roles.guard';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { UpdatePreferencesDto } from '../dto/update-preferences.dto';
import { UpdateProfileDto } from '../dto/update-profile.dto';
import { ChangePasswordDto } from '../dto/change-password.dto';

@Controller('identity/users')
export class UserController {
  @Get('me/preferences')
  @UseGuards(JwtAuthGuard)
  getPreferences(@CurrentUser('sub') userId: number) {
    return this.userService.getPreferences(userId);
  }

  @Patch('me/preferences')
  @UseGuards(JwtAuthGuard)
  updatePreferences(@CurrentUser('sub') userId: number, @Body() dto: UpdatePreferencesDto) {
    return this.userService.updatePreferences(userId, dto.categoryIds);
  }
  constructor(private readonly userService: UserService) { }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async getMyProfile(@CurrentUser('sub') userId: number): Promise<UserResponseDto> {
    return this.userService.getUserProfile(userId);
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  list(): Promise<UserResponseDto[]> {
    return this.userService.listUsers();
  }

  @Patch('me')
  @UseGuards(JwtAuthGuard)
  updateMyProfile(@CurrentUser('sub') userId: number, @Body() dto: UpdateProfileDto) {
    return this.userService.updateProfile(userId, dto);
  }

  @Patch('me/password')
  @UseGuards(JwtAuthGuard)
  changeMyPassword(
    @CurrentUser() user: { sub: number; passwordResetRequired?: boolean },
    @Body() dto: ChangePasswordDto,
  ) {
    return this.userService.changePassword(user.sub, dto, user.passwordResetRequired === true);
  }

  @Patch('me/avatar')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(FileInterceptor('file', {
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_request, file, callback) => {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
        return callback(new BadRequestException('Ảnh phải là JPG, PNG hoặc WebP.'), false);
      }
      callback(null, true);
    },
  }))
  updateMyAvatar(@CurrentUser('sub') userId: number, @UploadedFile() file: Express.Multer.File) {
    return this.userService.updateAvatar(userId, file);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  create(@Body() dto: CreateUserDto): Promise<UserResponseDto> {
    return this.userService.createUser(dto);
  }

  @Get('suggestions')
  @UseGuards(JwtAuthGuard)
  getSuggestions(
    @CurrentUser('sub') userId: number,
    @Query('limit') limit?: string,
  ) {
    return this.userService.getSuggestedUsers(userId, limit ? Number(limit) : 5);
  }

  @Get('search')
  @UseGuards(OptionalJwtAuthGuard)
  searchUsers(
    @Query('q') q?: string,
    @CurrentUser('sub') userId?: number,
  ) {
    return this.userService.searchUsers(q || '', userId);
  }

  @Get(':id')
  getProfile(@Param('id', ParseIntPipe) id: number) {
    return this.getPublicProfile(id);
  }

  @Get(':id/public')
  async getPublicProfile(@Param('id', ParseIntPipe) id: number) {
    const user = await this.userService.getUserProfile(id);
    return {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      avatarUrl: user.avatarUrl,
      authProvider: user.authProvider,
      bio: user.bio,
      followersCount: user.followersCount ?? 0,
      followingCount: user.followingCount ?? 0,
    };
  }

  @Post(':id/follow')
  @UseGuards(JwtAuthGuard)
  toggleFollow(
    @CurrentUser('sub') currentUserId: number,
    @Param('id', ParseIntPipe) targetUserId: number,
  ) {
    if (currentUserId === targetUserId) {
      throw new BadRequestException('Không thể tự theo dõi chính mình.');
    }
    return this.userService.toggleFollow(currentUserId, targetUserId);
  }

  @Get(':id/follow-stats')
  @UseGuards(JwtAuthGuard)
  getFollowStats(
    @Param('id', ParseIntPipe) targetUserId: number,
    @CurrentUser('sub') currentUserId: number,
  ) {
    return this.userService.getFollowStats(targetUserId, currentUserId);
  }

  @Get(':id/followers')
  @UseGuards(OptionalJwtAuthGuard)
  getFollowers(
    @Param('id', ParseIntPipe) targetUserId: number,
    @CurrentUser('sub') currentUserId?: number,
  ) {
    return this.userService.getFollowList(targetUserId, 'followers', currentUserId);
  }

  @Get(':id/following')
  @UseGuards(OptionalJwtAuthGuard)
  getFollowing(
    @Param('id', ParseIntPipe) targetUserId: number,
    @CurrentUser('sub') currentUserId?: number,
  ) {
    return this.userService.getFollowList(targetUserId, 'following', currentUserId);
  }

  // Token ký với { sub, username, role } nên lấy mã người dùng từ 'sub'
  @Patch(':id/status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  updateStatus(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateUserStatusDto, @CurrentUser('sub') currentUserId: number): Promise<UserResponseDto> {
    return this.userService.updateStatus(id, dto, currentUserId);
  }

  @Patch(':id/role')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  updateRole(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateUserRoleDto, @CurrentUser('sub') currentUserId: number): Promise<UserResponseDto> {
    return this.userService.updateRole(id, dto, currentUserId);
  }
}
