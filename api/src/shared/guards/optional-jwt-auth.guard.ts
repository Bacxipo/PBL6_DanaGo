import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { getJwtSecret } from '../utils/jwt.utils';
import { PrismaService } from '../database/prisma.service';
import { checkSessionUser } from './session-user';

@Injectable()
export class OptionalJwtAuthGuard implements CanActivate {
    constructor(
        private readonly jwtService: JwtService,
        private readonly prisma: PrismaService,
    ) { }

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const request = context.switchToHttp().getRequest();
        const authHeader = request.headers.authorization;

        // Không có token → vẫn cho qua (khác với JwtAuthGuard)
        if (!authHeader || !authHeader.startsWith('Bearer ')) return true;

        let payload: Record<string, any>;
        try {
            const token = authHeader.split(' ')[1];
            payload = await this.jwtService.verifyAsync(token, {
                secret: getJwtSecret(),
            });
        } catch {
            return true; // Token lỗi → vẫn cho qua như khách (không throw)
        }

        // Tài khoản bị khóa / không còn tồn tại → xem như khách, không gắn user
        const session = await checkSessionUser(this.prisma, payload);
        if (session.ok) request.user = session.user;
        return true;
    }
}
