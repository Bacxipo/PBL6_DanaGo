import { ExecutionContext } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../database/prisma.service';
import { OptionalJwtAuthGuard } from './optional-jwt-auth.guard';

function mockHttpContext(authorization?: string) {
  const request: Record<string, any> = {
    headers: authorization ? { authorization } : {},
  };
  const context = {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;
  return { context, request };
}

describe('OptionalJwtAuthGuard', () => {
  let guard: OptionalJwtAuthGuard;
  let jwtService: { verifyAsync: jest.Mock };
  let findUnique: jest.Mock;

  beforeEach(() => {
    jwtService = { verifyAsync: jest.fn() };
    findUnique = jest.fn().mockResolvedValue({ status: 'ACTIVE', role: 'USER' });
    const prisma = { user: { findUnique } } as unknown as PrismaService;
    guard = new OptionalJwtAuthGuard(jwtService as unknown as JwtService, prisma);
  });

  it('cho qua và không gọi verify khi không có Bearer token', async () => {
    const { context, request } = mockHttpContext();
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(jwtService.verifyAsync).not.toHaveBeenCalled();
    expect(request.user).toBeUndefined();
  });

  it('gắn request.user khi token hợp lệ', async () => {
    const payload = { sub: 7, role: 'USER' };
    jwtService.verifyAsync.mockResolvedValue(payload);
    const { context, request } = mockHttpContext('Bearer valid');

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.user).toEqual(payload);
  });

  it('vẫn cho qua và không gắn user khi token lỗi', async () => {
    jwtService.verifyAsync.mockRejectedValue(new Error('expired'));
    const { context, request } = mockHttpContext('Bearer expired');

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.user).toBeUndefined();
  });

  it('xem như khách khi tài khoản đã bị khóa', async () => {
    jwtService.verifyAsync.mockResolvedValue({ sub: 7, role: 'USER' });
    findUnique.mockResolvedValue({ status: 'LOCKED', role: 'USER' });
    const { context, request } = mockHttpContext('Bearer still-valid');

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.user).toBeUndefined();
  });
});
