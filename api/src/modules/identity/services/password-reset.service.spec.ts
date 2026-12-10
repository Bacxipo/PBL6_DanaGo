import * as nodemailer from 'nodemailer';
import { UserRepository } from '../repositories/user.repository';
import { PasswordResetService } from './password-reset.service';

jest.mock('nodemailer', () => ({
  createTransport: jest.fn(),
}));

describe('PasswordResetService', () => {
  const user = {
    id: 12,
    email: 'person@example.com',
    fullName: 'Dana User',
    hasPassword: true,
  };
  const userRepository = {
    findByEmail: jest.fn(),
  };
  const sendMail = jest.fn();
  let service: PasswordResetService;

  beforeEach(() => {
    jest.restoreAllMocks();
    userRepository.findByEmail.mockClear();
    sendMail.mockClear();
    jest.mocked(nodemailer.createTransport).mockClear();
    process.env.SMTP_HOST = 'smtp.example.com';
    process.env.SMTP_PORT = '587';
    process.env.SMTP_USER = 'smtp-user';
    process.env.SMTP_PASSWORD = 'smtp-password';
    process.env.SMTP_FROM = 'DanaGo <noreply@example.com>';
    userRepository.findByEmail.mockResolvedValue(user);
    sendMail.mockResolvedValue({});
    jest.mocked(nodemailer.createTransport).mockReturnValue({
      sendMail,
    } as unknown as nodemailer.Transporter);
    service = new PasswordResetService(userRepository as unknown as UserRepository);
  });

  afterEach(() => {
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_PORT;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASSWORD;
    delete process.env.SMTP_FROM;
    delete process.env.SMTP_SECURE;
  });

  it('emails a temporary password that can be used once to authenticate the reset flow', async () => {
    const result = await service.requestReset(' PERSON@EXAMPLE.COM ');
    const email = sendMail.mock.calls[0][0];
    const temporaryPassword = email.text.match(/mật khẩu tạm thời của bạn là: ([a-f0-9]{20})/i)?.[1];

    expect(userRepository.findByEmail).toHaveBeenCalledWith('person@example.com');
    expect(result.message).toContain('Nếu email thuộc tài khoản');
    expect(temporaryPassword).toBeDefined();
    expect(await service.authenticateTemporaryPassword(user.id, temporaryPassword!)).toBe(true);
    expect(service.hasAuthenticatedReset(user.id)).toBe(true);
  });

  it('expires an unused temporary password after 15 minutes', async () => {
    const issuedAt = Date.now();
    jest.spyOn(Date, 'now').mockReturnValue(issuedAt);
    await service.requestReset(user.email);
    const email = sendMail.mock.calls[0][0];
    const temporaryPassword = email.text.match(/mật khẩu tạm thời của bạn là: ([a-f0-9]{20})/i)?.[1];

    jest.spyOn(Date, 'now').mockReturnValue(issuedAt + 15 * 60 * 1000);

    expect(service.hasPendingCredential(user.id)).toBe(false);
    expect(await service.authenticateTemporaryPassword(user.id, temporaryPassword!)).toBe(false);
  });

  it('returns the generic response without sending mail for unknown email addresses', async () => {
    userRepository.findByEmail.mockResolvedValue(null);

    const result = await service.requestReset('unknown@example.com');

    expect(result.message).toContain('Nếu email thuộc tài khoản');
    expect(sendMail).not.toHaveBeenCalled();
  });
});
