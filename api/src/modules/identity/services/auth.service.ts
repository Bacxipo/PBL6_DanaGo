import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { ConflictException, ServiceUnavailableException, UnauthorizedException, ForbiddenException, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { UserRepository } from '../repositories/user.repository';
import { RegisterDto } from '../dto/register.dto';
import { LoginDto } from '../dto/login.dto';
import { AuthResponseDto } from '../dto/auth-response.dto';
import { UserMapper } from '../mappers/user.mapper';
import { UserAlreadyExistsException } from '../exceptions/user-already-exists.exception';
import { InvalidCredentialsException } from '../exceptions/invalid-credentials.exception';
import { LinkGoogleDto } from '../dto/google-login.dto';
import { HttpException, HttpStatus } from '@nestjs/common';
import { PasswordResetService } from './password-reset.service';

// Cổng đăng nhập: 'user' = web người dùng + mobile, 'admin' = WebAdmin
export type LoginPortal = 'user' | 'admin';

const isStaffRole = (role: string) => role === 'ADMIN' || role === 'STAFF';

@Injectable()
export class AuthService {
  private readonly linkAttempts = new Map<string, { count: number; expires: number }>();
  constructor(
    private readonly userRepository: UserRepository,
    private readonly jwtService: JwtService,
    private readonly passwordResetService: PasswordResetService,
  ) { }

  async register(dto: RegisterDto): Promise<AuthResponseDto> {
    const email = dto.email.trim().toLowerCase();
    const username = dto.username.trim();
    const existingEmail = await this.userRepository.findByEmail(email);
    if (existingEmail) {
      if (!existingEmail.hasPassword) {
        throw new ConflictException('Email này đã được tạo bằng Google. Vui lòng đăng nhập bằng Google.');
      }
      throw new UserAlreadyExistsException('Email', email);
    }

    const existingUsername = await this.userRepository.findByUsername(username);
    if (existingUsername) {
      throw new UserAlreadyExistsException('Tên đăng nhập', username);
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    const newUser = await this.userRepository.create({
      username,
      fullName: dto.fullName.trim(),
      email,
      passwordHash,
      hasPassword: true,
      avatarUrl: dto.avatarUrl,
      bio: dto.bio,
      role: 'USER',
      status: 'ACTIVE',
    });

    const accessToken = this.generateToken(newUser.id, newUser.username, newUser.role);

    return {
      accessToken,
      user: UserMapper.toResponseDto(newUser),
    };
  }

  async login(dto: LoginDto, portal: LoginPortal = 'user'): Promise<AuthResponseDto> {
    const user = await this.userRepository.findByEmailOrUsername(dto.emailOrUsername);
    if (!user) {
      throw new InvalidCredentialsException();
    }

    if (!user.hasPassword) {
      throw new UnauthorizedException('Tài khoản này sử dụng đăng nhập bằng Google. Vui lòng chọn "Đăng nhập bằng Google".');
    }

    if (user.status === 'LOCKED') {
      throw new ForbiddenException('Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.');
    }

    const hasPendingReset = this.passwordResetService.hasPendingCredential(user.id);
    const isResetPasswordLogin = hasPendingReset
      && await this.passwordResetService.authenticateTemporaryPassword(user.id, dto.password);
    if (hasPendingReset && !isResetPasswordLogin) {
      throw new InvalidCredentialsException();
    }
    if (!hasPendingReset && !(await bcrypt.compare(dto.password, user.passwordHash))) {
      throw new InvalidCredentialsException();
    }

    // Kiểm tra cổng sau khi đúng mật khẩu, để người ngoài không dò được tài khoản nào là quản trị
    this.assertPortal(user.role, portal);

    const accessToken = this.generateToken(user.id, user.username, user.role, isResetPasswordLogin);

    return {
      accessToken,
      user: UserMapper.toResponseDto(user),
      passwordResetRequired: isResetPasswordLogin,
    };
  }

  requestPasswordReset(email: string) {
    return this.passwordResetService.requestReset(email);
  }

  async loginWithGoogleIdToken(idToken: string): Promise<AuthResponseDto> {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY
      || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
    if (!url || !key) throw new ServiceUnavailableException('Chưa cấu hình Supabase Auth.');
    // A separate client for every request prevents sharing mobile users' sessions.
    const client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: {
        fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(15000) }),
      },
    });
    // Supabase verifies Google's signature, issuer, expiration and accepted audience.
    // Never trust an email obtained only by decoding the token.
    const { data, error } = await client.auth.signInWithIdToken({
      provider: 'google', token: idToken,
    });
    if (error || !data.session) {
      throw new UnauthorizedException('Không xác minh được tài khoản Google. Kiểm tra token và Google Client ID.');
    }
    // Reuse web account lookup, account-status checks and DanaGo JWT issuance.
    return this.loginWithGoogle(data.session.access_token);
  }

  private async verifyGoogle(accessToken: string) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY
      || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
    if (!url || !key) throw new ServiceUnavailableException('Chưa cấu hình Supabase Auth.');
    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await client.auth.getUser(accessToken);
    const identity = data.user;
    if (error || !identity?.email || !identity.email_confirmed_at
      || !identity.identities?.some((item) => item.provider === 'google')) {
      throw new UnauthorizedException('Phiên đăng nhập Google không hợp lệ.');
    }
    return { ...identity, email: identity.email, identities: identity.identities! };
  }

  async linkGoogle(dto: LinkGoogleDto): Promise<AuthResponseDto> {
    const identity = await this.verifyGoogle(dto.accessToken);
    const now = Date.now();
    for (const [key, attempt] of this.linkAttempts) {
      if (attempt.expires <= now) this.linkAttempts.delete(key);
    }
    const attempt = this.linkAttempts.get(identity.id) ?? { count: 0, expires: now + 600000 };
    if (attempt.count >= 5) throw new HttpException('Đã thử quá nhiều lần. Vui lòng thử lại sau 10 phút.', HttpStatus.TOO_MANY_REQUESTS);
    attempt.count++;
    this.linkAttempts.set(identity.id, attempt);
    const user = await this.userRepository.findByEmail(identity.email!);
    if (!user || !user.hasPassword || !(await bcrypt.compare(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('Mật khẩu DanaGo không đúng.');
    }
    if (user.status !== 'ACTIVE') throw new ForbiddenException('Tài khoản chưa hoạt động hoặc đã bị khóa.');
    // Google chỉ dùng ở cổng người dùng: không liên kết Google cho tài khoản quản trị
    this.assertPortal(user.role, 'user');
    const linked = await this.userRepository.linkSupabaseIdentity(user.id, identity.id, user.passwordHash);
    this.linkAttempts.delete(identity.id);
    return { accessToken: this.generateToken(linked.id, linked.username, linked.role), user: UserMapper.toResponseDto(linked) };
  }

  async loginWithGoogle(accessToken: string): Promise<AuthResponseDto> {
    const identity = await this.verifyGoogle(accessToken);
    const googleIdentity = identity.identities!.find((item) => item.provider === 'google');
    const picture = googleIdentity?.identity_data?.avatar_url
      || googleIdentity?.identity_data?.picture
      || identity.user_metadata.avatar_url
      || identity.user_metadata.picture;
    let avatarUrl: string | null = null;
    if (typeof picture === 'string' && picture.length <= 255) {
      try {
        if (new URL(picture).protocol === 'https:') avatarUrl = picture;
      } catch { /* Missing or invalid photos use the default avatar. */ }
    }
    let user = await this.userRepository.findBySupabaseId(identity.id);
    if (!user) {
      const email = identity.email.trim().toLowerCase();
      const existingUser = await this.userRepository.findByEmail(email);

      if (existingUser) {
        throw new ConflictException({
          code: 'ACCOUNT_LINK_REQUIRED',
          message: 'Nhập mật khẩu DanaGo để liên kết tài khoản Google.',
        });
      }
      try {
        user = await this.userRepository.create({
          supabaseId: identity.id,
          hasPassword: false,
          username: `gg_${identity.id.replace(/-/g, '')}`,
          email,
          fullName: String(identity.user_metadata.full_name || email.split('@')[0]).slice(0, 100),
          // Google-only users start without a local password; password login cannot be used until they set one.
          passwordHash: await bcrypt.hash(randomBytes(48).toString('hex'), 10),
          role: 'USER', status: 'ACTIVE',
        });
      } catch (error) {
        if (error?.code !== 'P2002') throw error;
        user = await this.userRepository.findBySupabaseId(identity.id);
        if (!user) throw new ConflictException('Email đã được sử dụng. Vui lòng đăng nhập bằng mật khẩu.');
      }
    }
    if (user.status !== 'ACTIVE') throw new ForbiddenException('Tài khoản chưa hoạt động hoặc đã bị khóa.');
    this.assertPortal(user.role, 'user');
    const hasCustomAvatar = user.avatarUrl && !/^https:\/\/[^/]*googleusercontent\.com\//i.test(user.avatarUrl);
    if (!hasCustomAvatar && (user.avatarUrl ?? null) !== avatarUrl) {
      user = await this.userRepository.update(user.id, { avatarUrl });
    }
    return { accessToken: this.generateToken(user.id, user.username, user.role), user: UserMapper.toResponseDto(user) };
  }

  // Tách cổng theo nghiệp vụ: ADMIN/STAFF chỉ vào WebAdmin, USER chỉ vào web người dùng + mobile
  private assertPortal(role: string, portal: LoginPortal): void {
    if (portal === 'user' && isStaffRole(role)) {
      throw new ForbiddenException('Tài khoản quản trị chỉ được đăng nhập tại cổng quản trị (WebAdmin).');
    }
    if (portal === 'admin' && !isStaffRole(role)) {
      throw new ForbiddenException('Tài khoản này không có quyền truy cập cổng quản trị (chỉ dành cho ADMIN và STAFF).');
    }
  }

  private generateToken(
    userId: number,
    username: string,
    role: string,
    passwordResetRequired = false,
  ): string {
    const payload = { sub: userId, username, role, passwordResetRequired };
    return this.jwtService.sign(payload);
  }
}
