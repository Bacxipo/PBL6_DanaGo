import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { getJwtSecret } from '../utils/jwt.utils';
import { PrismaService } from '../database/prisma.service';
import { checkSessionUser } from './session-user';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) { }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Vui lòng cung cấp mã xác thực JWT Token trong Header Authorization.');
    }

    const token = authHeader.split(' ')[1];
    let payload: Record<string, any>;
    try {
      payload = await this.jwtService.verifyAsync(token, {
        secret: getJwtSecret(),
      });
    } catch {
      throw new UnauthorizedException('Mã xác thực JWT Token không hợp lệ hoặc đã hết hạn.');
    }

    // Token đúng chữ ký nhưng tài khoản đã bị khóa / xóa → kết thúc phiên (401)
    const session = await checkSessionUser(this.prisma, payload);
    if (!session.ok) throw new UnauthorizedException(session.reason);

    request.user = session.user;
    return true;
  }
}
