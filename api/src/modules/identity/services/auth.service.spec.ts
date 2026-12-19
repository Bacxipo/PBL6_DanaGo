import { ConflictException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { UserRole, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { InvalidCredentialsException } from '../exceptions/invalid-credentials.exception';
import { UserAlreadyExistsException } from '../exceptions/user-already-exists.exception';
import { UserRepository } from '../repositories/user.repository';
import { AuthService } from './auth.service';
import { PasswordResetService } from './password-reset.service';

describe('AuthService', () => {
  let service: AuthService;
  let userRepository: {
    findByEmail: jest.Mock;
    findByUsername: jest.Mock;
    findByEmailOrUsername: jest.Mock;
    create: jest.Mock;
  };
  let jwtService: { sign: jest.Mock };
  let passwordResetService: {
    hasPendingCredential: jest.Mock;
    authenticateTemporaryPassword: jest.Mock;
    requestReset: jest.Mock;
  };

  const mockUser = {
    id: 1,
    username: 'tester',
    fullName: 'Tester',
    email: 'tester@example.com',
    supabaseId: null,
    hasPassword: true,
    passwordHash: bcrypt.hashSync('ok', 4),
    avatarUrl: null,
    bio: null,
    role: UserRole.USER,
    status: UserStatus.ACTIVE,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    phoneNumber: null,
  };

  beforeEach(async () => {
    userRepository = {
      findByEmail: jest.fn(),
      findByUsername: jest.fn(),
      findByEmailOrUsername: jest.fn(),
      create: jest.fn(),
    };
    jwtService = { sign: jest.fn().mockReturnValue('signed-jwt') };
    passwordResetService = {
      hasPendingCredential: jest.fn().mockReturnValue(false),
      authenticateTemporaryPassword: jest.fn(),
      requestReset: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UserRepository, useValue: userRepository },
        { provide: JwtService, useValue: jwtService },
        { provide: PasswordResetService, useValue: passwordResetService },
      ],
    }).compile();

    service = module.get(AuthService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('register', () => {
    it('tạo tài khoản mới và trả về accessToken cùng user DTO', async () => {
      userRepository.findByEmail.mockResolvedValue(null);
      userRepository.findByUsername.mockResolvedValue(null);
      userRepository.create.mockResolvedValue(mockUser);

      const res = await service.register({
        username: ' tester ',
        fullName: ' Tester ',
        email: ' TESTER@example.com ',
        password: 'password123',
      });

      expect(userRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          username: 'tester',
          email: 'tester@example.com',
          role: 'USER',
          status: 'ACTIVE',
        }),
      );
      expect(res.accessToken).toBe('signed-jwt');
      expect((res.user as any).passwordHash).toBeUndefined();
    });

    it('ném ConflictException nếu email đã đăng ký bằng Google và UserAlreadyExistsException nếu trùng email/username', async () => {
      userRepository.findByEmail.mockResolvedValueOnce({ ...mockUser, hasPassword: false });
      await expect(
        service.register({ username: 'a', fullName: 'A', email: 'g@example.com', password: 'password123' }),
      ).rejects.toThrow(ConflictException);

      userRepository.findByEmail.mockResolvedValueOnce(mockUser);
      await expect(
        service.register({ username: 'a', fullName: 'A', email: 'tester@example.com', password: 'password123' }),
      ).rejects.toThrow(UserAlreadyExistsException);

      userRepository.findByEmail.mockResolvedValueOnce(null);
      userRepository.findByUsername.mockResolvedValueOnce(mockUser);
      await expect(
        service.register({ username: 'tester', fullName: 'A', email: 'new@example.com', password: 'password123' }),
      ).rejects.toThrow(UserAlreadyExistsException);
    });
  });

  describe('login', () => {
    it('từ chối khi không tìm thấy user, tài khoản Google, hoặc tài khoản bị khóa', async () => {
      userRepository.findByEmailOrUsername.mockResolvedValueOnce(null);
      await expect(service.login({ emailOrUsername: 'none', password: '123' })).rejects.toThrow(
        InvalidCredentialsException,
      );

      userRepository.findByEmailOrUsername.mockResolvedValueOnce({ ...mockUser, hasPassword: false });
      await expect(service.login({ emailOrUsername: 'g@example.com', password: '123' })).rejects.toThrow(
        UnauthorizedException,
      );

      userRepository.findByEmailOrUsername.mockResolvedValueOnce({ ...mockUser, status: UserStatus.LOCKED });
      await expect(service.login({ emailOrUsername: 'tester', password: '123' })).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('từ chối sai mật khẩu và kiểm tra cổng admin/user', async () => {
      userRepository.findByEmailOrUsername.mockResolvedValue(mockUser);
      await expect(service.login({ emailOrUsername: 'tester', password: 'wrong' })).rejects.toThrow(
        InvalidCredentialsException,
      );

      await expect(service.login({ emailOrUsername: 'tester', password: 'ok' }, 'admin')).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('đăng nhập bằng mật khẩu tạm thành công với passwordResetRequired = true', async () => {
      userRepository.findByEmailOrUsername.mockResolvedValue(mockUser);
      passwordResetService.hasPendingCredential.mockReturnValue(true);
      passwordResetService.authenticateTemporaryPassword.mockResolvedValue(true);

      const res = await service.login({ emailOrUsername: 'tester', password: 'temp-password' });
      expect(res.passwordResetRequired).toBe(true);
      expect(res.accessToken).toBe('signed-jwt');
    });
  });
});
