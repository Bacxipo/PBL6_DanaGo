import { JwtService } from '@nestjs/jwt';
import { UserRole } from '@prisma/client';

export interface TestJwtPayload {
  sub: number;
  email?: string;
  role?: UserRole;
}

export function signTestToken(
  jwtService: JwtService,
  payload: TestJwtPayload,
): string {
  return jwtService.sign({
    sub: payload.sub,
    email: payload.email ?? `user${payload.sub}@test.local`,
    role: payload.role ?? UserRole.USER,
  });
}
