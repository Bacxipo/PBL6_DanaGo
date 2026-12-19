import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'node:crypto';
import * as nodemailer from 'nodemailer';
import { UserRepository } from '../repositories/user.repository';

const RESET_PASSWORD_TTL_MS = 15 * 60 * 1000;
const GENERIC_RESPONSE = 'Nếu email thuộc tài khoản có mật khẩu, mật khẩu tạm thời sẽ được gửi đến email đó.';

interface ResetCredential {
  passwordHash: string;
  expiresAt: number;
  authenticated: boolean;
  authenticatedUntil?: number;
}

@Injectable()
export class PasswordResetService {
  // shortcut: lưu trong RAM sẽ mất khi restart và chỉ chạy được 1 instance, chuyển sang DB/Redis khi scale >1 instance
  private readonly credentials = new Map<number, ResetCredential>();

  constructor(private readonly userRepository: UserRepository) {}

  private pruneExpired(now = Date.now()): void {
    for (const [uid, cred] of this.credentials.entries()) {
      const exp = cred.authenticated ? cred.authenticatedUntil : cred.expiresAt;
      if (!exp || exp <= now) this.credentials.delete(uid);
    }
  }

  async requestReset(email: string): Promise<{ message: string }> {
    this.pruneExpired();
    const user = await this.userRepository.findByEmail(email.trim().toLowerCase());
    if (!user || !user.hasPassword) return { message: GENERIC_RESPONSE };

    const password = randomBytes(10).toString('hex');
    const credential: ResetCredential = {
      passwordHash: await bcrypt.hash(password, 10),
      expiresAt: Date.now() + RESET_PASSWORD_TTL_MS,
      authenticated: false,
    };
    const previousCredential = this.credentials.get(user.id);
    this.credentials.set(user.id, credential);

    try {
      await this.sendResetPasswordEmail(user.email, user.fullName, password);
    } catch {
      if (this.credentials.get(user.id) === credential) {
        if (previousCredential) this.credentials.set(user.id, previousCredential);
        else this.credentials.delete(user.id);
      }
      throw new ServiceUnavailableException('Không thể gửi email đặt lại mật khẩu. Vui lòng thử lại sau.');
    }

    return { message: GENERIC_RESPONSE };
  }

  hasPendingCredential(userId: number): boolean {
    const credential = this.credentials.get(userId);
    if (!credential) return false;
    const expiresAt = credential.authenticated
      ? credential.authenticatedUntil
      : credential.expiresAt;
    if (!expiresAt || expiresAt <= Date.now()) {
      this.credentials.delete(userId);
      return false;
    }
    return true;
  }

  async authenticateTemporaryPassword(userId: number, password: string): Promise<boolean> {
    const credential = this.credentials.get(userId);
    const now = Date.now();
    if (!credential || credential.expiresAt <= now
      || (credential.authenticated && (credential.authenticatedUntil ?? 0) <= now)) {
      if (credential && (!credential.authenticated || (credential.authenticatedUntil ?? 0) <= now)) {
        this.credentials.delete(userId);
      }
      return false;
    }

    if (!(await bcrypt.compare(password, credential.passwordHash))) return false;
    credential.authenticated = true;
    credential.authenticatedUntil = now + RESET_PASSWORD_TTL_MS;
    return true;
  }

  hasAuthenticatedReset(userId: number): boolean {
    const credential = this.credentials.get(userId);
    if (!credential?.authenticated || !credential.authenticatedUntil || credential.authenticatedUntil <= Date.now()) {
      if (credential?.authenticated) this.credentials.delete(userId);
      return false;
    }
    return true;
  }

  async matchesAuthenticatedPassword(userId: number, password: string): Promise<boolean> {
    const credential = this.credentials.get(userId);
    return this.hasAuthenticatedReset(userId)
      && Boolean(credential && await bcrypt.compare(password, credential.passwordHash));
  }

  clearReset(userId: number): void {
    this.credentials.delete(userId);
  }

  private async sendResetPasswordEmail(email: string, fullName: string, password: string): Promise<void> {
    const textContent = [
      `Xin chào ${fullName || 'bạn'},`,
      '',
      `Mật khẩu tạm thời của bạn là: ${password}`,
      'Mật khẩu này có hiệu lực trong 15 phút. Sau khi đăng nhập, hãy vào Cá nhân > Cài đặt tài khoản để đặt mật khẩu mới.',
      '',
      'Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này.',
    ].join('\n');

    const webhookUrl = process.env.MAIL_WEBHOOK_URL?.trim();
    if (webhookUrl) {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          secret: process.env.MAIL_WEBHOOK_SECRET || 'danago-mail-secret-2026',
          to: email,
          subject: 'Mật khẩu tạm thời DanaGo',
          text: textContent,
        }),
      });
      if (!res.ok) {
        throw new Error(`Mail webhook failed: ${res.status}`);
      }
      const data = await res.json().catch(() => null) as { ok?: boolean } | null;
      if (data && data.ok === false) {
        throw new Error('Mail webhook rejected request (invalid secret).');
      }
      return;
    }

    const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, SMTP_FROM } = process.env;
    const port = Number(SMTP_PORT || 587);
    if (!SMTP_HOST || !SMTP_USER || !SMTP_PASSWORD || !Number.isInteger(port) || port <= 0) {
      throw new Error('SMTP configuration is incomplete.');
    }

    const transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port,
      secure: process.env.SMTP_SECURE?.toLowerCase() === 'true',
      auth: { user: SMTP_USER, pass: SMTP_PASSWORD },
    });

    await transporter.sendMail({
      from: SMTP_FROM || SMTP_USER,
      to: email,
      subject: 'Mật khẩu tạm thời DanaGo',
      text: textContent,
    });
  }
}
