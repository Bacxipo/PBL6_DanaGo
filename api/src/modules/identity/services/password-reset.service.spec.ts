import { ServiceUnavailableException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { UserRepository } from '../repositories/user.repository';
import { PasswordResetService } from './password-reset.service';

describe('PasswordResetService', () => {
  let service: PasswordResetService;
  let userRepository: { findByEmail: jest.Mock };
  let sendMailSpy: jest.SpyInstance;

  beforeEach(async () => {
    userRepository = {
      findByEmail: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PasswordResetService,
        { provide: UserRepository, useValue: userRepository },
      ],
    }).compile();

    service = module.get<PasswordResetService>(PasswordResetService);
    sendMailSpy = jest
      .spyOn(service as unknown as { sendResetPasswordEmail: (...args: unknown[]) => Promise<void> }, 'sendResetPasswordEmail')
      .mockResolvedValue(undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('trả về thông báo chung khi email không tồn tại hoặc không có mật khẩu', async () => {
    userRepository.findByEmail.mockResolvedValueOnce(null);
    const res1 = await service.requestReset('unknown@example.com');
    expect(res1.message).toContain('mật khẩu tạm thời');
    expect(sendMailSpy).not.toHaveBeenCalled();

    userRepository.findByEmail.mockResolvedValueOnce({ id: 2, email: 'google@example.com', fullName: 'GG', hasPassword: false });
    const res2 = await service.requestReset('google@example.com');
    expect(res2.message).toContain('mật khẩu tạm thời');
    expect(sendMailSpy).not.toHaveBeenCalled();
  });

  it('xác thực mật khẩu tạm trong thời hạn 15 phút và từ chối khi quá 15 phút', async () => {
    let now = 1_700_000_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => now);

    userRepository.findByEmail.mockResolvedValue({
      id: 1,
      email: 'user@example.com',
      fullName: 'Nguyen Van A',
      hasPassword: true,
    });

    await service.requestReset('USER@example.com');
    const tempPassword = sendMailSpy.mock.calls[0][2] as string;

    expect(service.hasPendingCredential(1)).toBe(true);
    expect(await service.authenticateTemporaryPassword(1, 'sai-mat-khau')).toBe(false);
    expect(await service.authenticateTemporaryPassword(1, tempPassword)).toBe(true);
    expect(service.hasAuthenticatedReset(1)).toBe(true);
    expect(await service.matchesAuthenticatedPassword(1, tempPassword)).toBe(true);

    // Tua thời gian vượt quá 15 phút (15 * 60 * 1000 ms)
    now += 15 * 60 * 1000 + 1;
    expect(service.hasPendingCredential(1)).toBe(false);
    expect(service.hasAuthenticatedReset(1)).toBe(false);
    expect(await service.authenticateTemporaryPassword(1, tempPassword)).toBe(false);
  });

  it('xóa sạch mật khẩu tạm sau khi đổi mật khẩu (clearReset)', async () => {
    userRepository.findByEmail.mockResolvedValue({
      id: 10,
      email: 'user10@example.com',
      fullName: 'User 10',
      hasPassword: true,
    });

    await service.requestReset('user10@example.com');
    const tempPassword = sendMailSpy.mock.calls[0][2] as string;
    expect(await service.authenticateTemporaryPassword(10, tempPassword)).toBe(true);

    service.clearReset(10);

    expect(service.hasPendingCredential(10)).toBe(false);
    expect(service.hasAuthenticatedReset(10)).toBe(false);
    expect(await service.matchesAuthenticatedPassword(10, tempPassword)).toBe(false);
    expect(await service.authenticateTemporaryPassword(10, tempPassword)).toBe(false);
  });

  it('báo lỗi 503 và không lưu credential mới nếu gửi email thất bại', async () => {
    userRepository.findByEmail.mockResolvedValue({
      id: 5,
      email: 'fail@example.com',
      fullName: 'Fail User',
      hasPassword: true,
    });
    sendMailSpy.mockRejectedValueOnce(new Error('SMTP down'));

    await expect(service.requestReset('fail@example.com')).rejects.toThrow(ServiceUnavailableException);
    expect(service.hasPendingCredential(5)).toBe(false);
  });
});
